alter table entitlements
    add column show_in_catalog boolean not null default false,
    add column display_order integer not null default 0 check (display_order >= 0);

update entitlements
set show_in_catalog = true,
    display_order = case key when 'max_cards' then 10 when 'max_members' then 20 else 30 end
where key in ('max_cards', 'max_members', 'max_wallets');
