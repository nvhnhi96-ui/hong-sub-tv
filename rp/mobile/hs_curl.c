/* SPDX-License-Identifier: AGPL-3.0-only  -- see hs_curl.h */
#define HS_CURL_IMPL
#include "hs_curl.h"
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <errno.h>
#include <time.h>
#include <pthread.h>
#include <unistd.h>
#include <fcntl.h>
#include <poll.h>
#include <sys/types.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <netdb.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <mbedtls/ssl.h>
#include <mbedtls/x509_crt.h>
#include <mbedtls/ctr_drbg.h>
#include <mbedtls/entropy.h>
#include <mbedtls/asn1.h>
#include <mbedtls/pem.h>
#include "hs_cacert.h"   /* const char hs_cacert[]: the Mozilla CA list (curl.se/ca/cacert.pem), made at build time */

/* ---- issuer certificates a server forgot to send ----
   A server should send its certificate AND the ones between it and a root in the list above. Sony's push server
   sends only its own (checked 7/12/2026: "CN=*.np.communication.playstation.net", issued by "COMODO RSA Domain
   Validation Secure Server CA", 1 certificate sent), so Mbed TLS cannot reach a root and curl ends with
   CURLE_PEER_FAILED_VERIFICATION. A certificate says where its issuer's certificate can be downloaded (Authority
   Information Access, "CA Issuers"); browsers, Windows and chiaki-ng's OpenSSL build follow that.

   What is done here, only after such a failure:
     1. connect once more just to read what the server sends (nothing from that connection is trusted or used);
     2. while the chain does not reach a root of the built-in list, download the issuer of its last certificate from
        the address written in that certificate (plain http, public addresses only, at most 64 KB, at most 3 steps);
     3. accept the downloaded certificates only if Mbed TLS then verifies the whole chain, for this host name, up to a
        root of the built-in list: dates, signatures, CA flags and the name are all checked as for any connection;
     4. keep them for this run of the app, add them to the certificate list of curl handles, and try the transfer again.
   Anything else (wrong name, expired, a chain that leads to an unknown root, a download that is not the issuer) is
   left as the failure it was. */
static pthread_mutex_t hs_mx = PTHREAD_MUTEX_INITIALIZER;
static char *hs_extra;                 /* PEM text of the accepted issuer certificates */
static size_t hs_extra_len;
static unsigned hs_extra_n;
static void (*hs_logfn)(const char *);
static int hs_local;
static char hs_bad_host[256];          /* a host whose chain could not be repaired is not tried again for a minute */
static time_t hs_bad_until;

#define HS_PEM_BEGIN "-----BEGIN CERTIFICATE-----\n"
#define HS_PEM_END "-----END CERTIFICATE-----\n"
#define HS_MAX_FETCH 65536
#define HS_MAX_EXTRA 12

void hs_curl_set_log(void (*fn)(const char *line)) { hs_logfn = fn; }
void hs_curl_test_local(int on) { hs_local = on; }
unsigned hs_curl_extra_count(void) { unsigned n; pthread_mutex_lock(&hs_mx); n = hs_extra_n; pthread_mutex_unlock(&hs_mx); return n; }

static void hs_say(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void hs_say(const char *fmt, ...)
{
	char b[400]; va_list ap;
	if(!hs_logfn) return;
	va_start(ap, fmt); vsnprintf(b, sizeof(b), fmt, ap); va_end(ap);
	hs_logfn(b);
}

static void hs_ca(CURL *c)
{
	struct curl_blob b;
	pthread_mutex_lock(&hs_mx);
	if(hs_extra_len)
	{
		size_t n = sizeof(hs_cacert) - 1;
		char *all = malloc(n + 1 + hs_extra_len + 1);
		if(all)
		{
			memcpy(all, hs_cacert, n); all[n] = '\n';
			memcpy(all + n + 1, hs_extra, hs_extra_len); all[n + 1 + hs_extra_len] = 0;
			b.data = all; b.len = n + 1 + hs_extra_len; b.flags = CURL_BLOB_COPY;
			curl_easy_setopt(c, CURLOPT_CAINFO_BLOB, &b);
			free(all);
			pthread_mutex_unlock(&hs_mx);
			return;
		}
	}
	pthread_mutex_unlock(&hs_mx);
	b.data = (void *)hs_cacert; b.len = sizeof(hs_cacert) - 1; b.flags = CURL_BLOB_NOCOPY;
	curl_easy_setopt(c, CURLOPT_CAINFO_BLOB, &b);
}

CURL *hs_curl_easy_init(void)
{
	CURL *c = curl_easy_init();
	if(c) hs_ca(c);
	return c;
}

CURLcode hs_curl_easy_setopt(CURL *curl, CURLoption opt, ...)
{
	va_list ap; va_start(ap, opt);
	CURLcode r;
	if(opt < CURLOPTTYPE_OBJECTPOINT) { long v = va_arg(ap, long); r = curl_easy_setopt(curl, opt, v); }
	else if(opt < CURLOPTTYPE_FUNCTIONPOINT) { void *v = va_arg(ap, void *); r = curl_easy_setopt(curl, opt, v); }
	else if(opt < CURLOPTTYPE_OFF_T) { void (*v)(void) = va_arg(ap, void (*)(void)); r = curl_easy_setopt(curl, opt, v); }
	else if(opt < CURLOPTTYPE_BLOB) { curl_off_t v = va_arg(ap, curl_off_t); r = curl_easy_setopt(curl, opt, v); }
	else
	{
		void *v = va_arg(ap, void *);
		if(opt == CURLOPT_CAINFO_BLOB && !v) { hs_ca(curl); r = CURLE_OK; }   /* keep trusting the built-in list */
		else r = curl_easy_setopt(curl, opt, v);
	}
	va_end(ap);
	return r;
}

/* ---- 1. what the server sends ---- */
#ifdef MSG_NOSIGNAL
#define HS_NOSIG MSG_NOSIGNAL
#else
#define HS_NOSIG 0
#endif

static int hs_connect(const char *host, const char *port, int ms)
{
	struct addrinfo hints, *res = NULL, *ai; int fd = -1;
	memset(&hints, 0, sizeof(hints)); hints.ai_socktype = SOCK_STREAM; hints.ai_family = AF_UNSPEC;
	if(getaddrinfo(host, port, &hints, &res) || !res) return -1;
	for(ai = res; ai; ai = ai->ai_next)
	{
		int fl, r;
		fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
		if(fd < 0) continue;
		fl = fcntl(fd, F_GETFL, 0); fcntl(fd, F_SETFL, fl | O_NONBLOCK);
		r = connect(fd, ai->ai_addr, ai->ai_addrlen);
		if(r < 0 && errno == EINPROGRESS)
		{
			struct pollfd pf; int e = 0; socklen_t el = sizeof(e);
			pf.fd = fd; pf.events = POLLOUT; pf.revents = 0;
			if(poll(&pf, 1, ms) == 1 && !getsockopt(fd, SOL_SOCKET, SO_ERROR, &e, &el) && !e) r = 0;
		}
		if(r == 0)
		{
			struct timeval tv; tv.tv_sec = ms / 1000; tv.tv_usec = (ms % 1000) * 1000;
			fcntl(fd, F_SETFL, fl);
			setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
			setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
#ifdef SO_NOSIGPIPE
			{ int one = 1; setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof(one)); }
#endif
			break;
		}
		close(fd); fd = -1;
	}
	freeaddrinfo(res);
	return fd;
}

static int hs_bio_send(void *ctx, const unsigned char *buf, size_t len)
{
	ssize_t n = send(*(int *)ctx, buf, len, HS_NOSIG);
	return n < 0 ? MBEDTLS_ERR_SSL_TIMEOUT : (int)n;
}

static int hs_bio_recv(void *ctx, unsigned char *buf, size_t len)
{
	ssize_t n = recv(*(int *)ctx, buf, len, 0);
	return n < 0 ? MBEDTLS_ERR_SSL_TIMEOUT : n == 0 ? MBEDTLS_ERR_SSL_CONN_EOF : (int)n;
}

/* the certificates the server sends, its own first, added to *out. Read only: this connection checks nothing. */
static int hs_peek(const char *host, const char *port, mbedtls_x509_crt *out, int *why)
{
	mbedtls_ssl_context ssl; mbedtls_ssl_config conf; mbedtls_ctr_drbg_context drbg; mbedtls_entropy_context ent;
	int ok = 0, fd = hs_connect(host, port, 6000);
	*why = 1;   /* 1: no connection, otherwise the handshake's Mbed TLS code */
	if(fd < 0) return 0;
	mbedtls_ssl_init(&ssl); mbedtls_ssl_config_init(&conf); mbedtls_ctr_drbg_init(&drbg); mbedtls_entropy_init(&ent);
	if(!mbedtls_ctr_drbg_seed(&drbg, mbedtls_entropy_func, &ent, (const unsigned char *)"hs-chain", 8)
		&& !mbedtls_ssl_config_defaults(&conf, MBEDTLS_SSL_IS_CLIENT, MBEDTLS_SSL_TRANSPORT_STREAM, MBEDTLS_SSL_PRESET_DEFAULT))
	{
		mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_NONE);
		mbedtls_ssl_conf_rng(&conf, mbedtls_ctr_drbg_random, &drbg);
		if(!mbedtls_ssl_setup(&ssl, &conf) && !mbedtls_ssl_set_hostname(&ssl, host))
		{
			const mbedtls_x509_crt *c; int r, n = 0;
			mbedtls_ssl_set_bio(&ssl, &fd, hs_bio_send, hs_bio_recv, NULL);
			do r = mbedtls_ssl_handshake(&ssl); while(r == MBEDTLS_ERR_SSL_WANT_READ || r == MBEDTLS_ERR_SSL_WANT_WRITE);
			*why = r;
			for(c = mbedtls_ssl_get_peer_cert(&ssl); c && n < 6; c = c->next, n++)
				if(c->raw.p && c->raw.len && !mbedtls_x509_crt_parse_der(out, c->raw.p, c->raw.len)) ok = 1;
			if(!r) mbedtls_ssl_close_notify(&ssl);
		}
	}
	mbedtls_ssl_free(&ssl); mbedtls_ssl_config_free(&conf); mbedtls_ctr_drbg_free(&drbg); mbedtls_entropy_free(&ent);
	close(fd);
	return ok;
}

/* ---- 2. where a certificate says its issuer's certificate is ---- */
static int hs_aia_url(const mbedtls_x509_crt *crt, char *url, size_t cap)
{
	static const unsigned char AIA[] = { 0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x01, 0x01 };        /* 1.3.6.1.5.5.7.1.1 authorityInfoAccess */
	static const unsigned char CA_ISSUERS[] = { 0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x30, 0x02 }; /* 1.3.6.1.5.5.7.48.2 caIssuers */
	unsigned char *p = crt->v3_ext.p; const unsigned char *end; size_t len;
	if(!p || !crt->v3_ext.len) return 0;
	end = p + crt->v3_ext.len;
	if(mbedtls_asn1_get_tag(&p, end, &len, MBEDTLS_ASN1_CONSTRUCTED | MBEDTLS_ASN1_SEQUENCE)) return 0;   /* Extensions */
	end = p + len;
	while(p < end)
	{
		const unsigned char *xend; size_t xl, ol; int aia;
		if(mbedtls_asn1_get_tag(&p, end, &xl, MBEDTLS_ASN1_CONSTRUCTED | MBEDTLS_ASN1_SEQUENCE)) return 0;   /* Extension */
		xend = p + xl;
		if(mbedtls_asn1_get_tag(&p, xend, &ol, MBEDTLS_ASN1_OID)) return 0;
		aia = ol == sizeof(AIA) && !memcmp(p, AIA, ol);
		p += ol;
		if(aia)
		{
			const unsigned char *vend; size_t l; int crit;
			if(p < xend && *p == MBEDTLS_ASN1_BOOLEAN && mbedtls_asn1_get_bool(&p, xend, &crit)) return 0;
			if(mbedtls_asn1_get_tag(&p, xend, &l, MBEDTLS_ASN1_OCTET_STRING)) return 0;
			vend = p + l;
			if(mbedtls_asn1_get_tag(&p, vend, &l, MBEDTLS_ASN1_CONSTRUCTED | MBEDTLS_ASN1_SEQUENCE)) return 0;
			vend = p + l;
			while(p < vend)
			{
				const unsigned char *dend; size_t dl, ml, ul, i; int ca;
				if(mbedtls_asn1_get_tag(&p, vend, &dl, MBEDTLS_ASN1_CONSTRUCTED | MBEDTLS_ASN1_SEQUENCE)) return 0;   /* AccessDescription */
				dend = p + dl;
				if(mbedtls_asn1_get_tag(&p, dend, &ml, MBEDTLS_ASN1_OID)) return 0;
				ca = ml == sizeof(CA_ISSUERS) && !memcmp(p, CA_ISSUERS, ml);
				p += ml;
				if(ca && p < dend && *p == (MBEDTLS_ASN1_CONTEXT_SPECIFIC | 6))   /* uniformResourceIdentifier */
				{
					p++;
					if(mbedtls_asn1_get_len(&p, dend, &ul)) return 0;
					if(ul > 10 && ul < cap && !memcmp(p, "http://", 7))
					{
						for(i = 0; i < ul && p[i] > 0x20 && p[i] < 0x7F; i++) ;
						if(i == ul) { memcpy(url, p, ul); url[ul] = 0; return 1; }
					}
				}
				p = (unsigned char *)dend;
			}
			return 0;
		}
		p = (unsigned char *)xend;
	}
	return 0;
}

/* the download goes to public addresses only: a certificate must not be able to point the app at the home network */
static int hs_public_addr(const struct sockaddr *sa)
{
	if(hs_local) return 1;
	if(sa->sa_family == AF_INET)
	{
		uint32_t a = ntohl(((const struct sockaddr_in *)sa)->sin_addr.s_addr);
		unsigned b0 = a >> 24, b1 = (a >> 16) & 255;
		if(b0 == 0 || b0 == 10 || b0 == 127 || b0 >= 224) return 0;
		if(b0 == 100 && (b1 & 0xC0) == 64) return 0;      /* 100.64.0.0/10 */
		if(b0 == 169 && b1 == 254) return 0;
		if(b0 == 172 && (b1 & 0xF0) == 16) return 0;
		if(b0 == 192 && b1 == 168) return 0;
		if((a >> 8) == 0xC00000 || (a >> 8) == 0xC00002) return 0;   /* 192.0.0.0/24, 192.0.2.0/24 */
		if(b0 == 198 && (b1 & 0xFE) == 18) return 0;      /* 198.18.0.0/15 */
		return 1;
	}
	if(sa->sa_family == AF_INET6)
	{
		const uint8_t *x = ((const struct sockaddr_in6 *)sa)->sin6_addr.s6_addr;
		if((x[0] & 0xE0) != 0x20) return 0;               /* global unicast 2000::/3 only */
		if(x[0] == 0x20 && x[1] == 0x02) return 0;        /* 6to4 */
		if(x[0] == 0x20 && x[1] == 0x01 && x[2] == 0 && x[3] == 0) return 0;   /* Teredo */
		return 1;
	}
	return 0;
}

static curl_socket_t hs_fetch_sock(void *user, curlsocktype purpose, struct curl_sockaddr *a)
{
	(void)user;
	if(purpose != CURLSOCKTYPE_IPCXN || !hs_public_addr(&a->addr)) return CURL_SOCKET_BAD;
	return socket(a->family, a->socktype, a->protocol);
}

struct hs_buf { unsigned char *p; size_t n; };

static size_t hs_fetch_cb(char *d, size_t s, size_t n, void *user)
{
	struct hs_buf *b = user; size_t k = s * n; unsigned char *q;
	if(b->n + k > HS_MAX_FETCH) return 0;
	q = realloc(b->p, b->n + k + 1);
	if(!q) return 0;
	b->p = q; memcpy(b->p + b->n, d, k); b->n += k; b->p[b->n] = 0;
	return k;
}

static int hs_fetch(const char *url, struct hs_buf *out)
{
	CURL *c; CURLcode r; long code = 0;
	if(strncmp(url, "http://", 7)) return 0;
	c = curl_easy_init();
	if(!c) return 0;
	curl_easy_setopt(c, CURLOPT_URL, url);
	curl_easy_setopt(c, CURLOPT_PROTOCOLS_STR, "http");
	curl_easy_setopt(c, CURLOPT_REDIR_PROTOCOLS_STR, "http");
	curl_easy_setopt(c, CURLOPT_FOLLOWLOCATION, 1L);
	curl_easy_setopt(c, CURLOPT_MAXREDIRS, 3L);
	curl_easy_setopt(c, CURLOPT_CONNECTTIMEOUT, 5L);
	curl_easy_setopt(c, CURLOPT_TIMEOUT, 8L);
	curl_easy_setopt(c, CURLOPT_MAXFILESIZE, (long)HS_MAX_FETCH);
	curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
	curl_easy_setopt(c, CURLOPT_FAILONERROR, 1L);
	curl_easy_setopt(c, CURLOPT_PROXY, "");
	curl_easy_setopt(c, CURLOPT_OPENSOCKETFUNCTION, hs_fetch_sock);
	curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, hs_fetch_cb);
	curl_easy_setopt(c, CURLOPT_WRITEDATA, out);
	r = curl_easy_perform(c);
	curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
	curl_easy_cleanup(c);
	return r == CURLE_OK && code == 200 && out->n > 0;
}

/* ---- 4. keep an accepted issuer certificate for this run ---- */
static int hs_keep(const unsigned char *der, size_t len)
{
	size_t cap = len * 2 + 256, ol = 0; int added = 0; char *q; unsigned char *pem;
	if(len > HS_MAX_FETCH || !(pem = malloc(cap))) return 0;
	if(mbedtls_pem_write_buffer(HS_PEM_BEGIN, HS_PEM_END, der, len, pem, cap, &ol) || ol < 2) { free(pem); return 0; }
	ol = strlen((char *)pem);
	pthread_mutex_lock(&hs_mx);
	if(hs_extra && strstr(hs_extra, (char *)pem)) ;   /* already there */
	else if(hs_extra_n < HS_MAX_EXTRA && (q = realloc(hs_extra, hs_extra_len + ol + 1)) != NULL)
	{
		hs_extra = q; memcpy(hs_extra + hs_extra_len, pem, ol + 1); hs_extra_len += ol; hs_extra_n++; added = 1;
	}
	pthread_mutex_unlock(&hs_mx);
	free(pem);
	return added;
}

/* ---- 2 + 3. complete the chain and check it; 1 = it now verifies with downloaded issuers, try the transfer again ---- */
static int hs_repair(const char *host, const char *port)
{
	mbedtls_x509_crt trust, chain, *last; uint32_t flags = 0; int ok = 0, served = 0, got = 0, hop, added = 0, n, why = 0;
	time_t now = time(NULL);
	pthread_mutex_lock(&hs_mx);
	n = !strcmp(hs_bad_host, host) && now < hs_bad_until;
	pthread_mutex_unlock(&hs_mx);
	if(n) return 0;
	mbedtls_x509_crt_init(&trust); mbedtls_x509_crt_init(&chain);
	/* the built-in list only: what is downloaded below counts only if it leads to one of these */
	if(mbedtls_x509_crt_parse(&trust, (const unsigned char *)hs_cacert, sizeof(hs_cacert)) < 0 || !trust.raw.p) goto out;
	if(!hs_peek(host, port, &chain, &why) || !chain.raw.p) { hs_say("chain: could not read the certificate %s sends (%s%04x)", host, why < 0 ? "-0x" : "", (unsigned)(why < 0 ? -why : why)); goto out; }
	for(last = &chain; last; last = last->next) served++;
	for(hop = 0; hop <= 3; hop++)
	{
		char url[512]; struct hs_buf b = { NULL, 0 }; mbedtls_x509_crt one; int pr;
		flags = 0;
		if(!mbedtls_x509_crt_verify(&chain, &trust, NULL, host, &flags, NULL, NULL)) { ok = 1; break; }
		if(flags != MBEDTLS_X509_BADCERT_NOT_TRUSTED) { hs_say("chain: %s is refused for another reason (0x%x), left as it is", host, (unsigned)flags); break; }
		if(hop == 3) { hs_say("chain: %s still has no known root after 3 steps", host); break; }
		for(last = &chain; last->next; last = last->next) ;
		if(!hs_aia_url(last, url, sizeof(url))) { hs_say("chain: the certificate of %s does not say where its issuer is", host); break; }
		if(!hs_fetch(url, &b)) { hs_say("chain: could not download the issuer from %s", url); free(b.p); break; }
		mbedtls_x509_crt_init(&one);
		pr = strstr((char *)b.p, "-----BEGIN CERTIFICATE-----")
			? mbedtls_x509_crt_parse(&one, b.p, b.n + 1) : mbedtls_x509_crt_parse_der(&one, b.p, b.n);
		free(b.p);
		if(pr < 0 || !one.raw.p || one.subject_raw.len != last->issuer_raw.len
			|| memcmp(one.subject_raw.p, last->issuer_raw.p, one.subject_raw.len)
			|| mbedtls_x509_crt_parse_der(&chain, one.raw.p, one.raw.len))
		{
			hs_say("chain: what %s gave is not the issuer's certificate", url);
			mbedtls_x509_crt_free(&one); break;
		}
		mbedtls_x509_crt_free(&one);
		got++;
		hs_say("chain: %s did not send its issuer, downloaded it from %s", host, url);
	}
	if(ok && got)
	{
		for(last = &chain, n = 0; last; last = last->next, n++)
			if(n >= served && hs_keep(last->raw.p, last->raw.len)) added++;
		hs_say("chain: %s verified up to a built-in root with %d downloaded certificate(s)", host, got);
	}
out:
	if(!(ok && got))
	{
		pthread_mutex_lock(&hs_mx);
		snprintf(hs_bad_host, sizeof(hs_bad_host), "%s", host); hs_bad_until = now + 60;
		pthread_mutex_unlock(&hs_mx);
	}
	mbedtls_x509_crt_free(&chain); mbedtls_x509_crt_free(&trust);
	(void)added;
	return ok && got;
}

CURLcode hs_curl_easy_perform(CURL *curl)
{
	CURLcode r = curl_easy_perform(curl), r2;
	char *url = NULL, *scheme = NULL, *host = NULL, *port = NULL; CURLU *u; int go = 0;
	if(r != CURLE_PEER_FAILED_VERIFICATION) return r;
	if(curl_easy_getinfo(curl, CURLINFO_EFFECTIVE_URL, &url) != CURLE_OK || !url || !(u = curl_url())) return r;
	if(!curl_url_set(u, CURLUPART_URL, url, CURLU_NON_SUPPORT_SCHEME)
		&& !curl_url_get(u, CURLUPART_SCHEME, &scheme, 0) && scheme && (!strcmp(scheme, "https") || !strcmp(scheme, "wss"))
		&& !curl_url_get(u, CURLUPART_HOST, &host, 0) && host && strlen(host) < sizeof(hs_bad_host))
	{
		if(curl_url_get(u, CURLUPART_PORT, &port, 0) || !port) port = NULL;
		go = hs_repair(host, port ? port : "443");
	}
	r2 = r;
	if(go)
	{
		hs_ca(curl);
		r2 = curl_easy_perform(curl);
		hs_say("chain: %s again with the downloaded issuer: %s", host, r2 == CURLE_OK ? "connected" : curl_easy_strerror(r2));
	}
	curl_free(scheme); curl_free(host); curl_free(port); curl_url_cleanup(u);
	return r2;
}
