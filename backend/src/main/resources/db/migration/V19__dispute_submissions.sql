alter table disputes drop constraint disputes_status_check;
alter table disputes add constraint disputes_status_check
    check (status in ('NEEDS_RESPONSE', 'WARNING_NEEDS_RESPONSE', 'UNDER_REVIEW', 'WON', 'LOST', 'EXPIRED'));

-- Funds movement has its own lifecycle, independent of the dispute decision.
alter table disputes add column funds_status varchar(20);
alter table disputes add column funds_event_created bigint;

create table dispute_submissions (
    transaction_id uuid primary key references transactions(id),
    operation_id uuid not null unique,
    filed_by uuid,
    confirmed_at timestamptz,
    submit_requested boolean not null,
    amount bigint not null check (amount > 0),
    reason varchar(255) not null,
    evidence text,
    next_attempt_at timestamptz,
    first_attempt_at timestamptz,
    error_code varchar(255)
);

create index dispute_submissions_due_idx on dispute_submissions(next_attempt_at)
    where error_code is null and next_attempt_at is not null;
