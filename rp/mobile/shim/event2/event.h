/* SPDX-License-Identifier: AGPL-3.0-only
   Hóng Sub phone build: the few libevent calls chiaki-lib's PSN connection (holepunch.c) makes to wait for an
   answer on its sockets, done with poll(). Android does not use it (chiaki-lib has its own path there). */
#ifndef HSRP_SHIM_EVENT2_EVENT_H
#define HSRP_SHIM_EVENT2_EVENT_H
#include <poll.h>
#include <stdlib.h>
#include <stdbool.h>
#include <sys/time.h>
#include <time.h>

typedef int evutil_socket_t;
#define EV_READ 0x02
#define EV_PERSIST 0x10
#define HS_EV_MAX 32
struct event_base;
struct event { struct event_base *base; evutil_socket_t fd; short what; void (*cb)(evutil_socket_t, short, void *); void *arg; bool added; };
struct event_base { struct event *ev[HS_EV_MAX]; int n; bool exit_now; bool has_deadline; long long deadline_ms; };

static inline long long hs_ev_now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (long long)t.tv_sec * 1000 + t.tv_nsec / 1000000; }
static inline struct event_base *event_base_new(void) { return (struct event_base *)calloc(1, sizeof(struct event_base)); }
static inline void event_base_free(struct event_base *b) { free(b); }
static inline struct event *event_new(struct event_base *b, evutil_socket_t fd, short what, void (*cb)(evutil_socket_t, short, void *), void *arg)
{ struct event *e = (struct event *)calloc(1, sizeof(struct event)); if(!e) return NULL; e->base = b; e->fd = fd; e->what = what; e->cb = cb; e->arg = arg; return e; }
static inline int event_add(struct event *e, const struct timeval *tv)
{ (void)tv; struct event_base *b = e->base; if(b->n >= HS_EV_MAX) return -1; b->ev[b->n++] = e; e->added = true; return 0; }
static inline void event_free(struct event *e)
{ if(!e) return; struct event_base *b = e->base; if(b) for(int i = 0; i < b->n; i++) if(b->ev[i] == e) { b->ev[i] = b->ev[--b->n]; break; } free(e); }
static inline int event_base_loopexit(struct event_base *b, const struct timeval *tv)
{ if(!tv) { b->exit_now = true; return 0; } b->has_deadline = true; b->deadline_ms = hs_ev_now_ms() + (long long)tv->tv_sec * 1000 + tv->tv_usec / 1000; return 0; }
static inline int event_base_dispatch(struct event_base *b)
{
	b->exit_now = false;
	for(;;)
	{
		struct pollfd p[HS_EV_MAX]; int n = b->n;
		for(int i = 0; i < n; i++) { p[i].fd = b->ev[i]->fd; p[i].events = POLLIN; p[i].revents = 0; }
		int wait = -1;
		if(b->has_deadline) { long long left = b->deadline_ms - hs_ev_now_ms(); if(left <= 0) { b->has_deadline = false; return 0; } wait = (int)left; }
		int r = poll(p, (nfds_t)n, wait);
		if(r < 0) return -1;
		for(int i = 0; i < n && r > 0; i++)
			if(p[i].revents & (POLLIN | POLLERR | POLLHUP)) b->ev[i]->cb(b->ev[i]->fd, EV_READ, b->ev[i]->arg);
		if(b->exit_now) { b->exit_now = false; b->has_deadline = false; return 0; }
	}
}
#endif
