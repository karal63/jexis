package com.jexis.jexis_backend.wallet.application.useCases;

import com.jexis.jexis_backend.common.web.error.DomainException;
import com.jexis.jexis_backend.wallet.domain.WalletCurrency;
import com.jexis.jexis_backend.wallet.domain.exceptions.WalletNotFoundException;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.treasury.FinancialAccount;
import com.stripe.net.RequestOptions;
import com.stripe.param.treasury.FinancialAccountRetrieveParams;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class GetDepositDetails {
    private static final String ABA = "financial_addresses.aba";
    private final GetWalletUseCase wallets;
    private final StripeClient stripe;

    public enum Status { ACTIVE, PENDING, UNAVAILABLE }

    public record Details(Status status, String currency, boolean testMode, String accountHolderName,
                          String bankName, String routingNumber, String accountNumber, List<String> supportedNetworks) {
        @Override public String toString() { return "Deposit details [" + status + "]"; }
    }

    public Details execute(UUID accountId, UUID walletId) {
        var wallet = wallets.execute(walletId);
        if (!accountId.equals(wallet.getAccount().getId())) throw new WalletNotFoundException();
        var options = RequestOptions.builder().setStripeAccount(wallet.getAccount().getConnectAccountId()).build();
        var params = FinancialAccountRetrieveParams.builder().addExpand(ABA + ".account_number").build();
        try {
            var account = stripe.v1().treasury().financialAccounts()
                    .retrieve(wallet.getStripeFinancialAccountId(), params, options);
            if (!wallet.getStripeFinancialAccountId().equals(account.getId())) throw new DepositLookupFailed();
            return details(account, wallet.getCurrency());
        } catch (StripeException ex) {
            throw new DepositLookupFailed();
        }
    }

    private Details details(FinancialAccount account, String currency) {
        boolean testMode = !Boolean.TRUE.equals(account.getLivemode());
        var unavailable = new Details(Status.UNAVAILABLE, currency, testMode, null, null, null, null, List.of());
        var restrictions = account.getPlatformRestrictions();
        if (!"open".equals(account.getStatus()) || account.getSupportedCurrencies() == null
                || !account.getSupportedCurrencies().contains(WalletCurrency.toStripe(currency))
                || (restrictions != null && "restricted".equals(restrictions.getInboundFlows()))) {
            return unavailable;
        }
        if (account.getPendingFeatures() != null && account.getPendingFeatures().contains(ABA)) {
            return new Details(Status.PENDING, currency, testMode, null, null, null, null, List.of());
        }
        if (account.getActiveFeatures() == null || !account.getActiveFeatures().contains(ABA)
                || account.getFinancialAddresses() == null) return unavailable;

        for (var address : account.getFinancialAddresses()) {
            var aba = address.getAba();
            if (!"aba".equals(address.getType()) || aba == null || address.getSupportedNetworks() == null
                    || !StringUtils.hasText(aba.getAccountHolderName()) || !StringUtils.hasText(aba.getBankName())
                    || !StringUtils.hasText(aba.getAccountNumber()) || !StringUtils.hasText(aba.getRoutingNumber())) {
                continue;
            }
            var networks = address.getSupportedNetworks().stream()
                    .map(network -> "domestic_wire_us".equals(network) ? "us_domestic_wire" : network)
                    .filter(network -> "ach".equals(network) || "us_domestic_wire".equals(network))
                    .distinct().toList();
            if (!networks.isEmpty()) {
                return new Details(Status.ACTIVE, currency, testMode, aba.getAccountHolderName(),
                        aba.getBankName(), aba.getRoutingNumber(), aba.getAccountNumber(), networks);
            }
        }
        return unavailable;
    }

    private static class DepositLookupFailed extends DomainException {
        DepositLookupFailed() {
            super(502, "DEPOSIT_LOOKUP_FAILED", "Could not retrieve deposit instructions");
        }
    }
}
