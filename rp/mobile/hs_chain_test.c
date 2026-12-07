/* SPDX-License-Identifier: AGPL-3.0-only
   hs-chain-test: checks hs_curl's repair of a certificate chain the server did not send in full (see hs_curl.c).
     hs-chain-test [--local] https://host[:port]/ ...
   For each address: a plain curl transfer (the built-in list only), then the same through hs_curl_easy_perform, then
   a new plain transfer (which now has the downloaded issuer). Prints one line per address:
     <url> plain=<curl code> fixed=<curl code> again=<curl code> extra=<certificates kept>
   (60 = the certificate was refused. A wss:// address is opened as holepunch.c does; a code other than 60 there
   means the certificate was accepted and the server answered something else than a web socket.)
   --local: the issuer may be downloaded from this computer and no proxy is used (tests with local servers). */
#define HS_CURL_IMPL
#include "hs_curl.h"
#include <stdio.h>
#include <string.h>

static int local;
static void say(const char *l) { printf("  | %s\n", l); fflush(stdout); }

static CURLcode run(const char *url, int fixed)
{
	CURL *c = hs_curl_easy_init(); CURLcode r;
	if(!c) return CURLE_FAILED_INIT;
	curl_easy_setopt(c, CURLOPT_URL, url);
	curl_easy_setopt(c, CURLOPT_CONNECT_ONLY, strncmp(url, "wss://", 6) ? 1L : 2L);   /* a web socket: as holepunch.c opens it */
	curl_easy_setopt(c, CURLOPT_CONNECTTIMEOUT, 15L);
	curl_easy_setopt(c, CURLOPT_TIMEOUT, 40L);
	curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
	if(local) curl_easy_setopt(c, CURLOPT_PROXY, "");
	r = fixed ? hs_curl_easy_perform(c) : curl_easy_perform(c);
	curl_easy_cleanup(c);
	return r;
}

int main(int argc, char **argv)
{
	int i;
	curl_global_init(CURL_GLOBAL_DEFAULT);
	hs_curl_set_log(say);
	for(i = 1; i < argc; i++)
	{
		CURLcode a, b, c;
		if(!strcmp(argv[i], "--local")) { local = 1; hs_curl_test_local(1); continue; }
		a = run(argv[i], 0); b = run(argv[i], 1); c = run(argv[i], 0);
		printf("%s plain=%d fixed=%d again=%d extra=%u\n", argv[i], (int)a, (int)b, (int)c, hs_curl_extra_count());
		fflush(stdout);
	}
	curl_global_cleanup();
	return 0;
}
