/* SPDX-License-Identifier: AGPL-3.0-only  -- see hs_curl.h */
#include <curl/curl.h>
#include <stdarg.h>
#include "hs_cacert.h"   /* const char hs_cacert[]: the Mozilla CA list (curl.se/ca/cacert.pem), made at build time */

static void hs_ca(CURL *c)
{
	struct curl_blob b; b.data = (void *)hs_cacert; b.len = sizeof(hs_cacert) - 1; b.flags = CURL_BLOB_NOCOPY;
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
