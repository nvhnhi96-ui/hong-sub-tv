# Tests for the WPCode snippets in wp/

Added 16/12/2026 with the security fixes the shop owner approved ("ok sửa đi").
The snippets run inside WordPress on the website; here `stub.php` stands in for the few WordPress (and WooCommerce)
functions they use, over a real MySQL/MariaDB database, so the SQL is the one the site runs.

## Run

```
mysql -uroot -e 'CREATE DATABASE IF NOT EXISTS hgs_test'
php wp/test/run.php            # all tests
php wp/test/run.php kho        # only tests whose name contains "kho" (also: vip, me, coupon, inbox)
```

One `PASS`/`FAIL` line per test, a summary at the end, exit code 1 if anything failed.
Every test starts from an empty database (all tables of `HGS_DB_NAME` are dropped), so use a database of its own.

Needs PHP 8 CLI with `mysqli`, and a MySQL or MariaDB server. Nothing is downloaded, nothing talks to the website:
calls to the AI (`wp_remote_post`) are answered by the test itself.

## Settings (environment)

| variable | default | |
|---|---|---|
| `HGS_DB_HOST` | `localhost` | `localhost` uses the unix socket |
| `HGS_DB_USER` | `root` | |
| `HGS_DB_PASS` | (empty) | |
| `HGS_DB_NAME` | `hgs_test` | dropped table by table before every test |
| `HGS_DB_PORT`, `HGS_DB_SOCKET` | | optional |
| `HGS_WP_DIR` | `wp/` | load the snippets from another folder, e.g. an older copy to see the tests fail on it |
| `HGS_TEST_SQL_ECHO` | | `1` prints every SQL error |

Example, the tests against the snippets as they were before the fixes:

```
mkdir -p /tmp/hgs-old-wp
for f in hong-sub-vip.php hong-sub-dem-khach.php kho-dich-chung.php hong-sub-cf-inbox.php hong-sub-nguoi-choi.php hong-sub-nguoi-choi-2.php; do
  git show <old-commit>:wp/$f > /tmp/hgs-old-wp/$f
done
HGS_WP_DIR=/tmp/hgs-old-wp php wp/test/run.php
```

## Files

- `stub.php`: WordPress stand-in (wpdb over mysqli, options, transients, REST routes and requests, admin pages and
  admin-post, nonces, hooks). Admin pages and redirects are recorded so a test can open them.
- `run.php`: loads the snippets (each must pass `php -l`, with `<?php ` put in front as WPCode does), then runs `t_*.php`.
- `t_kho.php`: shared translation store (`kho-dich-chung.php`): who may replace a line, history, "Câu bị thay" page.
- `t_vip.php`: `/vip/ask` daily caps, also the light file `hgs-vip.php` run under `php -S`.
- `t_me.php`: Hóng Xu (profiles per network, exchange only with real use, play minutes, invites).
- `t_coupon.php`: coupons from xu (WooCommerce `WC_Coupon` is stubbed).
- `t_cfinbox.php`: the Cloudflare inbox snippet parses and files pings.

A test names the snippet(s) it needs; when one did not load, the test fails with that reason.
