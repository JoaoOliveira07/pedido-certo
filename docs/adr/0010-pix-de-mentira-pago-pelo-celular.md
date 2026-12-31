# 0010. PIX de mentira pago pelo celular

- Status: aceito
- Data: 2026-12-31

## Contexto

A comparação com 40 pedidos (ADR 0009) prova a garantia, mas começa abstrata: quem não programa vê números, não um pagamento. Faltava uma pessoa pagar algo e ver o que acontece com aquele dinheiro.

## Decisão

- O painel cria um pedido de verdade e mostra um **QR Code** com o endereço `/pagar?p=<pedido>`. O celular abre o "Banco Faz de Conta", que confirma o pagamento pela mesma API. O painel consulta o pedido a cada 1,5 s e reage.
- O caminho do dinheiro é desenhado a partir de `PaymentTraceService`, que roda um pagamento nas duas integrações com o azar escolhido e **anota cada passo**. O painel só traduz os passos em texto e movimento: se o código mudar de comportamento, o desenho muda.
- A tela mostra **um caminho por vez**: primeiro a loja comum, depois o mesmo problema no sistema protegido. As duas ao mesmo tempo eram informação demais.
- A entrega em casa é só a contagem de caixas que o ERP simulado criou.
- O pedido do visitante segue pela API com Postgres. A comparação dos dois lados é simulada, e a página diz isso.

## Por que não um QR Code PIX

O código **não** segue o padrão BR Code e nenhum app de banco o aceita. É de propósito: uma demo não deve parecer uma cobrança real. A página do banco não pede nenhum dado, não usa marca de banco nenhum e avisa que é simulação.

## Consequências

- Quem tem o link de uma cobrança pode pagá-la. Como não há dinheiro nem dado pessoal, é aceitável; a chave é um UUID e some em 24 horas.
- O polling dura no máximo 5 minutos por cobrança e para com a aba escondida, para não gastar a cota do servidor.
- `PaymentTraceTest` exige que o número de caixas desenhadas seja igual ao número de pedidos no ERP.
