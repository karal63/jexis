alter table members add column display_name varchar(100);

create sequence user_public_id_seq;
alter table users add column public_id varchar(80);

update users
set public_id = coalesce(nullif(left(trim(both '-' from regexp_replace(
    translate(first_name || '-' || last_name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),
    '[^a-z0-9]+', '-', 'g'
)), 60), ''), 'user') || '-' || nextval('user_public_id_seq');

alter table users alter column public_id set not null;
alter table users add constraint uk_users_public_id unique (public_id);
