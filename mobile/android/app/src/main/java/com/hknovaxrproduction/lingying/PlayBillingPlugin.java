package com.hknovaxrproduction.lingying;

import android.app.Activity;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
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

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private BillingClient billingClient;
    @Nullable
    private PluginCall pendingPurchaseCall;
    @Nullable
    private String pendingProductId;
    @Nullable
    private String pendingProductType;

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
                pendingProductType = BillingClient.ProductType.SUBS;
                activity.runOnUiThread(() -> {
                    BillingResult launchResult = billingClient.launchBillingFlow(activity, flowParams);
                    if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        PluginCall activeCall = pendingPurchaseCall;
                        pendingPurchaseCall = null;
                        pendingProductId = null;
                        pendingProductType = null;
                        if (activeCall != null) {
                            activeCall.reject("Could not open Google Play purchase sheet: " + launchResult.getDebugMessage());
                        }
                    }
                });
            });
        }, call);
    }

    @PluginMethod
    public void queryInAppProducts(PluginCall call) {
        JSArray idsArray = call.getArray("productIds");
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        if (idsArray != null) {
            try {
                for (int i = 0; i < idsArray.length(); i++) {
                    String pid = idsArray.getString(i);
                    if (pid != null && !pid.trim().isEmpty()) {
                        products.add(QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(pid.trim())
                                .setProductType(BillingClient.ProductType.INAPP)
                                .build());
                    }
                }
            } catch (Exception e) {
                call.reject("Invalid productIds array.");
                return;
            }
        }
        if (products.isEmpty()) {
            JSObject out = new JSObject();
            out.put("products", new JSArray());
            call.resolve(out);
            return;
        }
        ensureConnected(() -> {
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(products)
                    .build();
            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Could not query in-app products: " + billingResult.getDebugMessage());
                    return;
                }
                JSArray arr = new JSArray();
                List<ProductDetails> list = productDetailsResult != null ? productDetailsResult.getProductDetailsList() : null;
                if (list != null) {
                    for (ProductDetails pd : list) {
                        JSObject item = new JSObject();
                        item.put("productId", pd.getProductId());
                        item.put("title", pd.getTitle());
                        item.put("name", pd.getName());
                        ProductDetails.OneTimePurchaseOfferDetails offer = pd.getOneTimePurchaseOfferDetails();
                        if (offer != null) {
                            item.put("formattedPrice", offer.getFormattedPrice());
                            item.put("priceCurrencyCode", offer.getPriceCurrencyCode());
                            item.put("priceAmountMicros", offer.getPriceAmountMicros());
                        }
                        arr.put(item);
                    }
                }
                JSObject out = new JSObject();
                out.put("products", arr);
                call.resolve(out);
            });
        }, call);
    }

    @PluginMethod
    public void purchaseInAppProduct(PluginCall call) {
        String productId = call.getString("productId", "");
        String userId = call.getString("userId", "");
        if (productId == null || productId.trim().isEmpty()) {
            call.reject("Missing productId.");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable.");
            return;
        }
        String cleanProductId = productId.trim();
        ensureConnected(() -> {
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(cleanProductId)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(product))
                    .build();
            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                List<ProductDetails> productDetailsList = productDetailsResult != null ? productDetailsResult.getProductDetailsList() : null;
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList == null || productDetailsList.isEmpty()) {
                    call.reject("Funding package '" + cleanProductId + "' is not active in Google Play Console yet.");
                    return;
                }
                ProductDetails details = productDetailsList.get(0);
                BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .build();
                BillingFlowParams.Builder flowBuilder = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(pdParams));
                if (userId != null && !userId.trim().isEmpty()) {
                    flowBuilder.setObfuscatedAccountId(userId.trim());
                }
                BillingFlowParams flowParams = flowBuilder.build();

                pendingPurchaseCall = call;
                pendingProductId = cleanProductId;
                pendingProductType = BillingClient.ProductType.INAPP;
                activity.runOnUiThread(() -> {
                    BillingResult launchResult = billingClient.launchBillingFlow(activity, flowParams);
                    if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        PluginCall activeCall = pendingPurchaseCall;
                        pendingPurchaseCall = null;
                        pendingProductId = null;
                        pendingProductType = null;
                        if (activeCall != null) {
                            activeCall.reject("Could not open Google Play purchase sheet: " + launchResult.getDebugMessage());
                        }
                    }
                });
            });
        }, call);
    }

    @PluginMethod
    public void consumePurchase(PluginCall call) {
        String purchaseToken = call.getString("purchaseToken", "");
        if (purchaseToken == null || purchaseToken.trim().isEmpty()) {
            call.reject("Missing purchaseToken.");
            return;
        }
        ensureConnected(() -> {
            ConsumeParams consumeParams = ConsumeParams.newBuilder()
                    .setPurchaseToken(purchaseToken.trim())
                    .build();
            billingClient.consumeAsync(consumeParams, (billingResult, outToken) -> {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK
                        || billingResult.getResponseCode() == BillingClient.BillingResponseCode.ITEM_NOT_OWNED) {
                    JSObject out = new JSObject();
                    out.put("ok", true);
                    out.put("purchaseToken", outToken);
                    call.resolve(out);
                } else {
                    call.reject("Could not consume purchase (" + billingResult.getResponseCode() + "): " + billingResult.getDebugMessage());
                }
            });
        }, call);
    }

    @PluginMethod
    public void queryUnconsumedInAppPurchases(PluginCall call) {
        ensureConnected(() -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
            billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Could not query pending top-ups: " + billingResult.getDebugMessage());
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
        String productType = pendingProductType;
        pendingPurchaseCall = null;
        pendingProductId = null;
        pendingProductType = null;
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

        // For consumable INAPP wallet packages, return purchase token immediately so the server verifies & credits
        // the wallet first; JS then calls consumePurchase() once the server confirms credit.
        if (BillingClient.ProductType.INAPP.equals(productType)) {
            call.resolve(toPurchaseJson(purchase, fallbackProductId));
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
