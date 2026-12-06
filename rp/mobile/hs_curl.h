/* SPDX-License-Identifier: AGPL-3.0-only
   Hóng Sub phone build: chiaki-lib's PSN code uses curl, which on phones (Mbed TLS) has no system certificate list.
   Forced into holepunch.c and aia.c: every curl handle trusts the Mozilla certificate list built into the app, also
   when the code clears the certificate list it set (CURLOPT_CAINFO_BLOB = NULL). */
#ifndef HSRP_CURL_H
#define HSRP_CURL_H
#include <curl/curl.h>
CURL *hs_curl_easy_init(void);
CURLcode hs_curl_easy_setopt(CURL *curl, CURLoption opt, ...);
#undef curl_easy_setopt
#define curl_easy_init hs_curl_easy_init
#define curl_easy_setopt hs_curl_easy_setopt
#endif
