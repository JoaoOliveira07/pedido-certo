-- Falha que o visitante escolheu para o próprio pedido. Fica no banco, e não em memória, porque
-- quem recebe o pagamento e quem entrega ao ERP podem ser instâncias diferentes.
create table demo_faults (
    order_id    uuid        primary key references orders (id) on delete cascade,
    fault       varchar(20) not null,
    injected_at timestamptz
);
