alter table authorizations add column stripe_created_at timestamp(6);
alter table transactions add column stripe_created_at timestamp(6);

create index authorizations_stripe_id_created_idx
    on authorizations (stripe_authorization_id, created_at, id);

create index authorizations_card_limit_holds_idx
    on authorizations (card_id, (coalesce(stripe_created_at, created_at)))
    where approved = true and status = 'PENDING';

create index transactions_card_limit_purchases_idx
    on transactions (card_id, (coalesce(stripe_created_at, created_at)))
    where type = 'CARD_TRANSACTION' and status = 'COMPLETED' and direction = 'DEBIT';

create index transactions_card_limit_captures_idx
    on transactions (authorization_id)
    where type = 'CARD_TRANSACTION' and status = 'COMPLETED' and direction = 'DEBIT';
