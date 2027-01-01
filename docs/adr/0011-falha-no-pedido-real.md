# 0011. A falha escolhida acontece no pedido real, e a página mostra as provas

## Contexto

O caminho do pagamento era simulado dos dois lados. O pedido real passava pela API em segundo plano e só
aparecia como um número no rodapé. Quem avalia o projeto não tinha como separar garantia de animação.

## Decisão

- A loja comum continua simulada. O lado protegido passou a ser o pedido real: o visitante escolhe a falha,
  ela é gravada em `demo_faults` e acontece uma vez, na entrega daquele pedido.
- A falha fica no Postgres, e não em memória, porque receber o pagamento e entregar ao ERP podem acontecer
  em instâncias diferentes.
- A trava é representada por um envio interrompido: nada é registrado e a mensagem fica reservada até a
  reserva vencer. É o mesmo estado que um processo morto deixa. O processo em si não é derrubado, porque
  outras pessoas estão usando a mesma instância.
- `GET /api/orders/{id}/proof` devolve o pedido, o histórico, a mensagem do outbox e a contagem no ERP com o
  SQL executado. O desenho da página é montado só com isso.
- Na Vercel a reserva é de 8 s (30 s no padrão), para quem assiste não esperar tanto. O lote caiu para 2, para
  caber na reserva mesmo com a latência máxima do painel.

## Consequências

- O caminho real depende do servidor: pode demorar, e a página diz que está esperando.
- O endpoint de prova é público, como o resto da demo. Num sistema real, exigiria autenticação.
- A garantia continua dependendo de o ERP reconhecer mensagens repetidas.
