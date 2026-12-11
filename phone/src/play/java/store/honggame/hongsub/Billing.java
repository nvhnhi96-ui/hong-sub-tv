package store.honggame.hongsub;

import android.app.Activity;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

/** Google Play copy (10/12/2026, the shop: "mở bán hiện tại luôn"): Gói phần mềm and VIP are sold through Google Play's
 *  own payment. Each plan is a one-time product bought again to extend (consumed once the shop's server has turned it
 *  on): hongsub_phanmem_1nam, hongsub_vip_1tuan, hongsub_vip_1thang, hongsub_vip_3thang, hongsub_vip_1nam.
 *  The page asks to buy; when Google says paid, the page sends the purchase token to the shop's server, which asks
 *  Google itself whether it is real, turns the plan on for this phone and answers the code; then the page asks to
 *  consume the purchase. A purchase not yet turned on (app closed, no network) comes back at the next start (pending()). */
final class Billing {
    static final boolean ON = true;
    private static BillingClient client;
    private static Activity act;

    private static void evt(JSONObject o) { MainActivity.event("gplay", o.toString()); }
    private static void evt(String t, String msg) {
        try { evt(new JSONObject().put("t", t).put("msg", msg == null ? "" : msg)); } catch (Exception ignored) { }
    }

    static void init(Activity a) {
        act = a;
        if (client != null) return;
        client = BillingClient.newBuilder(a.getApplicationContext())
                .setListener((res, list) -> {
                    int c = res.getResponseCode();
                    if (c == BillingClient.BillingResponseCode.OK && list != null) { for (Purchase p : list) report(p); }
                    else if (c == BillingClient.BillingResponseCode.USER_CANCELED) evt("cancel", "");
                    else if (c == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) pending();
                    else evt("err", res.getDebugMessage());
                })
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
    }

    private interface Then { void run(); }
    private static void ready(Then then) {
        if (client == null && act != null) init(act);
        if (client == null) { evt("err", "Google Play chưa sẵn sàng"); return; }
        if (client.isReady()) { then.run(); return; }
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) then.run();
                else evt("err", "Không kết nối được Google Play (" + r.getResponseCode() + ")");
            }
            @Override public void onBillingServiceDisconnected() { }
        });
    }

    private static void report(Purchase p) {
        try {
            if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) { evt("pending", ""); return; }
            if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) return;
            List<String> ids = p.getProducts();
            evt(new JSONObject().put("t", "buy").put("id", ids.isEmpty() ? "" : ids.get(0)).put("token", p.getPurchaseToken())
                    .put("order", p.getOrderId() == null ? "" : p.getOrderId()));
        } catch (Exception ignored) { }
    }

    /** opens Google Play's payment sheet for one plan; dev (this phone's Hóng Sub id) goes with the purchase, so the
     *  shop's server turns the plan on for this phone only */
    static void buy(String productId, String dev) {
        ready(() -> {
            QueryProductDetailsParams q = QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(
                    QueryProductDetailsParams.Product.newBuilder().setProductId(productId).setProductType(BillingClient.ProductType.INAPP).build())).build();
            client.queryProductDetailsAsync(q, (r, res) -> {
                List<ProductDetails> list = res == null ? null : res.getProductDetailsList();
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || list == null || list.isEmpty()) { evt("err", "Gói này chưa có trên CH Play"); return; }
                BillingFlowParams.Builder fb = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(list.get(0)).build()));
                if (dev != null && !dev.isEmpty() && dev.length() <= 64) fb.setObfuscatedAccountId(dev);
                BillingFlowParams f = fb.build();
                if (act == null) { evt("err", "Mở lại Hóng Sub rồi thử lại"); return; }
                act.runOnUiThread(() -> {
                    BillingResult br = client.launchBillingFlow(act, f);
                    if (br.getResponseCode() != BillingClient.BillingResponseCode.OK) evt("err", br.getDebugMessage());
                });
            });
        });
    }

    /** purchases paid but not yet consumed (the plan maybe not turned on yet): sent to the page again */
    static void pending() {
        ready(() -> client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (r, list) -> { if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null) for (Purchase p : list) report(p); }));
    }

    /** the shop's server has turned the plan on: the purchase is used up, so the plan can be bought again to extend it */
    static void consume(String token) {
        ready(() -> client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), (r, t) -> { }));
    }
}
