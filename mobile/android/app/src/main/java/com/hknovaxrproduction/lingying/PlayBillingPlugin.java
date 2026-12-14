package com.hknovaxrproduction.lingying;

import android.app.Activity;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private BillingClient billingClient;
    @Nullable
    private PluginCall pendingPurchaseCall;
    @Nullable
    private String pendingProductId;

    @Override
    public void load() {
        billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
    }

    private void ensureConnected(Runnable onReady, PluginCall call) {
        if (billingClient == null) {
            call.reject("Google Play Billing is unavailable on this device.");
            return;
        }
        if (billingClient.isReady()) {
            onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else {
                    call.reject("Google Play Billing setup failed: " + result.getDebugMessage());
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Next call will reconnect automatically.
            }
        });
    }

    @PluginMethod
    public void purchaseSubscription(PluginCall call) {
        String productId = call.getString("productId", "lingying_mobile_monthly_88hkd");
        String userId = call.getString("userId", "");
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable.");
            return;
        }
        ensureConnected(() -> {
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build();
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(product))
                    .build();
            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                List<ProductDetails> productDetailsList = productDetailsResult != null ? productDetailsResult.getProductDetailsList() : null;
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList == null || productDetailsList.isEmpty()) {
                    call.reject("Subscription product '" + productId + "' is not active in Google Play Console yet.");
                    return;
                }
                ProductDetails details = productDetailsList.get(0);
                List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
                if (offers == null || offers.isEmpty()) {
                    call.reject("No active base plan offer found for '" + productId + "'.");
                    return;
                }
                String offerToken = offers.get(0).getOfferToken();
                BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .setOfferToken(offerToken)
                        .build();
                BillingFlowParams.Builder flowBuilder = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(pdParams));
                if (userId != null && !userId.trim().isEmpty()) {
                    flowBuilder.setObfuscatedAccountId(userId.trim());
                }
                BillingFlowParams flowParams = flowBuilder.build();

                pendingPurchaseCall = call;
                pendingProductId = productId;
                activity.runOnUiThread(() -> {
                    BillingResult launchResult = billingClient.launchBillingFlow(activity, flowParams);
                    if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        PluginCall activeCall = pendingPurchaseCall;
                        pendingPurchaseCall = null;
                        if (activeCall != null) {
                            activeCall.reject("Could not open Google Play purchase sheet: " + launchResult.getDebugMessage());
                        }
                    }
                });
            });
        }, call);
    }

    @PluginMethod
    public void queryActiveSubscriptions(PluginCall call) {
        ensureConnected(() -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build();
            billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Could not query subscriptions: " + billingResult.getDebugMessage());
                    return;
                }
                JSArray arr = new JSArray();
                if (purchasesList != null) {
                    for (Purchase p : purchasesList) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            arr.put(toPurchaseJson(p, null));
                        }
                    }
                }
                JSObject out = new JSObject();
                out.put("purchases", arr);
                call.resolve(out);
            });
        }, call);
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, @Nullable List<Purchase> purchases) {
        PluginCall call = pendingPurchaseCall;
        String fallbackProductId = pendingProductId;
        pendingPurchaseCall = null;
        pendingProductId = null;
        if (call == null) return;

        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            call.reject("Purchase cancelled.");
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            call.reject("Google Play purchase failed (" + code + "): " + billingResult.getDebugMessage());
            return;
        }

        Purchase purchase = purchases.get(0);
        if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) {
            call.reject("Purchase is pending payment confirmation.");
            return;
        }

        if (!purchase.isAcknowledged()) {
            AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                    .setPurchaseToken(purchase.getPurchaseToken())
                    .build();
            billingClient.acknowledgePurchase(ackParams, ackResult -> {
                if (ackResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    call.resolve(toPurchaseJson(purchase, fallbackProductId));
                } else {
                    call.reject("Google Play purchase acknowledgement failed (" + ackResult.getResponseCode() + "): " + ackResult.getDebugMessage());
                }
            });
        } else {
            call.resolve(toPurchaseJson(purchase, fallbackProductId));
        }
    }

    private JSObject toPurchaseJson(Purchase p, @Nullable String fallbackProductId) {
        JSObject obj = new JSObject();
        String pid = (p.getProducts() != null && !p.getProducts().isEmpty()) ? p.getProducts().get(0) : fallbackProductId;
        obj.put("productId", pid != null ? pid : "lingying_mobile_monthly_88hkd");
        obj.put("purchaseToken", p.getPurchaseToken());
        if (p.getOrderId() != null) obj.put("orderId", p.getOrderId());
        obj.put("purchaseTime", p.getPurchaseTime());
        obj.put("autoRenewing", p.isAutoRenewing());
        return obj;
    }
}
