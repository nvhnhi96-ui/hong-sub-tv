package store.honggame.hongsub;

import android.app.Activity;

/** the copy downloaded from honggame.store: no Google Play payment (the Play copy has the real one) */
final class Billing {
    static final boolean ON = false;
    static void init(Activity a) { }
    static void buy(String productId, String dev) { }
    static void pending() { }
    static void consume(String token) { }
}
