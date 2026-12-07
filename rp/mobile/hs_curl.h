/* SPDX-License-Identifier: AGPL-3.0-only
   Hóng Sub phone build: chiaki-lib's PSN code uses curl, which on phones (Mbed TLS) has no system certificate list.
   Forced into holepunch.c and aia.c: every curl handle trusts the Mozilla certificate list built into the app, also
   when the code clears the certificate list it set (CURLOPT_CAINFO_BLOB = NULL).

   7/12/2026: and every transfer goes through hs_curl_easy_perform. Sony's push server
   (<ip>-pushcl.np.communication.playstation.net, the first step of playing away from home) sends its own certificate
   only, without the certificate of the authority that signed it. Computers get by (Windows and OpenSSL builds of
   chiaki-ng fetch the missing one); chiaki-lib on Mbed TLS says "custom chain repair unavailable for this TLS
   backend" and gives up, so on phones "Chơi khi không ở nhà" never got past "Đang mở đường qua PSN" (reports 2118,
   2120, 2123, 2149, 2204, 2256: iPhone and Android). hs_curl_easy_perform does that repair for Mbed TLS: see hs_curl.c */
#ifndef HSRP_CURL_H
#define HSRP_CURL_H
#include <curl/curl.h>
CURL *hs_curl_easy_init(void);
CURLcode hs_curl_easy_setopt(CURL *curl, CURLoption opt, ...);
CURLcode hs_curl_easy_perform(CURL *curl);
void hs_curl_set_log(void (*fn)(const char *line));   /* where the repair says what it did (one line at a time) */
unsigned hs_curl_extra_count(void);                    /* how many issuer certificates were fetched and accepted in this run */
void hs_curl_test_local(int on);                       /* tests only: the issuer may be fetched from this computer */
#ifndef HS_CURL_IMPL
#undef curl_easy_setopt
#define curl_easy_init hs_curl_easy_init
#define curl_easy_setopt hs_curl_easy_setopt
#define curl_easy_perform hs_curl_easy_perform
#endif
#endif
