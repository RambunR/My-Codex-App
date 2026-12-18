import Foundation
import UIKit
import Capacitor
import StoreKit

@objc(AppleBillingPlugin)
public class AppleBillingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppleBillingPlugin"
    public let jsName = "AppleBilling"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "purchaseSubscription", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "queryActiveSubscriptions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manageSubscriptions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "queryInAppProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchaseInAppProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finishTransaction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "queryUnfinishedConsumables", returnType: CAPPluginReturnPromise),
    ]

    private static let defaultProductId = "lingying_mobile_monthly_88hkd"
    private var updatesTask: Task<Void, Never>?

    override public func load() {
        updatesTask = Task.detached(priority: .background) {
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    // Only auto-finish subscriptions here; consumables wait until server credits the wallet.
                    if transaction.productType == .autoRenewable {
                        await transaction.finish()
                    }
                }
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    @objc func queryInAppProducts(_ call: CAPPluginCall) {
        let productIds = call.getArray("productIds", String.self) ?? []
        guard !productIds.isEmpty else {
            call.resolve(["products": []])
            return
        }
        Task {
            do {
                let products = try await Product.products(for: productIds)
                let serialized: [[String: Any]] = products.map { product in
                    [
                        "productId": product.id,
                        "title": product.displayName,
                        "name": product.displayName,
                        "formattedPrice": product.displayPrice,
                    ]
                }
                call.resolve(["products": serialized])
            } catch {
                call.reject("Could not load App Store products: \(error.localizedDescription)")
            }
        }
    }

    @objc func purchaseInAppProduct(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Missing productId.")
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Funding package '\(productId)' is not active in App Store Connect yet.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        // Do NOT finish consumable yet — JS calls finishTransaction() after server verifies & credits wallet.
                        let payload = Self.serializeTransaction(
                            transaction,
                            jwsRepresentation: verification.jwsRepresentation,
                            autoRenewing: false
                        )
                        call.resolve(payload)
                    case .unverified(_, let error):
                        call.reject("Apple StoreKit could not verify this funding purchase: \(error.localizedDescription)")
                    }
                case .userCancelled:
                    call.reject("Purchase cancelled.")
                case .pending:
                    call.reject("Purchase is pending approval.")
                @unknown default:
                    call.reject("Unexpected App Store purchase state.")
                }
            } catch {
                call.reject("App Store funding purchase failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func finishTransaction(_ call: CAPPluginCall) {
        guard let txIdStr = call.getString("transactionId"), let targetId = UInt64(txIdStr) else {
            call.resolve(["ok": false])
            return
        }
        Task {
            var finished = false
            for await result in Transaction.unfinished {
                if case .verified(let transaction) = result, transaction.id == targetId {
                    await transaction.finish()
                    finished = true
                    break
                }
            }
            call.resolve(["ok": finished, "transactionId": txIdStr])
        }
    }

    @objc func queryUnfinishedConsumables(_ call: CAPPluginCall) {
        let allowed = Set(call.getArray("productIds", String.self) ?? [])
        Task {
            var purchases: [[String: Any]] = []
            for await result in Transaction.unfinished {
                guard case .verified(let transaction) = result else { continue }
                guard transaction.productType == .consumable else { continue }
                if !allowed.isEmpty && !allowed.contains(transaction.productID) { continue }
                if transaction.revocationDate != nil { continue }
                purchases.append(
                    Self.serializeTransaction(
                        transaction,
                        jwsRepresentation: result.jwsRepresentation,
                        autoRenewing: false
                    )
                )
            }
            call.resolve(["purchases": purchases])
        }
    }

    @objc func purchaseSubscription(_ call: CAPPluginCall) {
        let productId = call.getString("productId") ?? Self.defaultProductId

        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Subscription product '\(productId)' is not active in App Store Connect yet.")
                    return
                }

                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        let autoRenewing = await Self.resolveAutoRenewing(for: product, transaction: transaction)
                        await transaction.finish()
                        let payload = Self.serializeTransaction(
                            transaction,
                            jwsRepresentation: verification.jwsRepresentation,
                            autoRenewing: autoRenewing
                        )
                        call.resolve(payload)
                    case .unverified(_, let error):
                        call.reject("Apple StoreKit could not verify this purchase: \(error.localizedDescription)")
                    }
                case .userCancelled:
                    call.reject("Purchase cancelled.")
                case .pending:
                    call.reject("Purchase is pending approval.")
                @unknown default:
                    call.reject("Unexpected App Store purchase state.")
                }
            } catch {
                call.reject("App Store purchase failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                let purchases = await Self.collectActiveSubscriptions()
                call.resolve(["purchases": purchases])
            } catch {
                call.reject("Could not restore App Store purchases: \(error.localizedDescription)")
            }
        }
    }

    @objc func queryActiveSubscriptions(_ call: CAPPluginCall) {
        Task {
            let purchases = await Self.collectActiveSubscriptions()
            call.resolve(["purchases": purchases])
        }
    }

    @objc func manageSubscriptions(_ call: CAPPluginCall) {
        Task { @MainActor in
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            let activeScene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
            if let windowScene = activeScene {
                do {
                    try await AppStore.showManageSubscriptions(in: windowScene)
                    let purchases = await Self.collectActiveSubscriptions()
                    call.resolve(["ok": true, "purchases": purchases])
                    return
                } catch {
                    // Fall through to Apple's official subscriptions URL below.
                }
            }
            if let url = URL(string: "https://apps.apple.com/account/subscriptions") {
                await UIApplication.shared.open(url)
                let purchases = await Self.collectActiveSubscriptions()
                call.resolve(["ok": true, "fallbackUrl": true, "purchases": purchases])
                return
            }
            call.reject("Could not open Apple subscription management.")
        }
    }

    private static func collectActiveSubscriptions() async -> [[String: Any]] {
        var purchases: [[String: Any]] = []
        let now = Date()

        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            guard transaction.productType == .autoRenewable else { continue }
            if transaction.revocationDate != nil { continue }
            if let expiration = transaction.expirationDate, expiration <= now { continue }

            let autoRenewing = await resolveAutoRenewing(forProductId: transaction.productID, transaction: transaction)
            purchases.append(
                serializeTransaction(
                    transaction,
                    jwsRepresentation: result.jwsRepresentation,
                    autoRenewing: autoRenewing
                )
            )
        }
        return purchases
    }

    private static func resolveAutoRenewing(forProductId productId: String, transaction: Transaction) async -> Bool {
        if let product = try? await Product.products(for: [productId]).first {
            return await resolveAutoRenewing(for: product, transaction: transaction)
        }
        return true
    }

    private static func resolveAutoRenewing(for product: Product, transaction: Transaction) async -> Bool {
        guard let statuses = try? await product.subscription?.status else {
            return true
        }
        for status in statuses {
            if case .verified(let statusTx) = status.transaction,
               statusTx.originalID == transaction.originalID,
               case .verified(let renewal) = status.renewalInfo {
                return renewal.willAutoRenew
            }
        }
        return true
    }

    private static func serializeTransaction(
        _ transaction: Transaction,
        jwsRepresentation: String,
        autoRenewing: Bool
    ) -> [String: Any] {
        let environment: String
        if #available(iOS 16.0, *) {
            environment = transaction.environment.rawValue
        } else {
            environment = transaction.environmentStringRepresentation
        }
        var out: [String: Any] = [
            "productId": transaction.productID,
            "transactionId": String(transaction.id),
            "originalTransactionId": String(transaction.originalID),
            "signedTransactionInfo": jwsRepresentation,
            "purchaseTimeMillis": Int64(transaction.purchaseDate.timeIntervalSince1970 * 1000),
            "autoRenewing": autoRenewing,
            "environment": environment,
        ]
        if let expirationDate = transaction.expirationDate {
            out["expiryTimeMillis"] = Int64(expirationDate.timeIntervalSince1970 * 1000)
        }
        return out
    }
}
