CREATE TABLE support_tickets (
    id uuid PRIMARY KEY,
    requester_id uuid NOT NULL REFERENCES users(id),
    assignee_id uuid REFERENCES users(id),
    subject varchar(160) NOT NULL,
    category varchar(32) NOT NULL CHECK (category IN ('ACCOUNT','CARDS','PAYMENTS','BILLING','TECHNICAL','OTHER')),
    status varchar(32) NOT NULL CHECK (status IN ('OPEN','IN_PROGRESS','WAITING_FOR_CUSTOMER','RESOLVED','REOPENED')),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    revision bigint NOT NULL,
    customer_unread boolean NOT NULL,
    agent_unread boolean NOT NULL,
    CHECK (requester_id <> assignee_id),
    CHECK (assignee_id IS NOT NULL OR status NOT IN ('IN_PROGRESS','WAITING_FOR_CUSTOMER'))
);
CREATE INDEX support_requester ON support_tickets (requester_id, updated_at DESC, id);
CREATE INDEX support_assignee ON support_tickets (assignee_id, updated_at DESC, id);

CREATE TABLE support_entries (
    id uuid PRIMARY KEY,
    ticket_id uuid NOT NULL REFERENCES support_tickets(id),
    revision bigint NOT NULL,
    author_id uuid NOT NULL REFERENCES users(id),
    kind varchar(32) NOT NULL CHECK (kind IN ('CUSTOMER','SUPPORT','CLAIMED','RETURNED','STATUS')),
    status varchar(32) NOT NULL,
    body varchar(4000),
    created_at timestamptz NOT NULL,
    UNIQUE (ticket_id, revision)
);
