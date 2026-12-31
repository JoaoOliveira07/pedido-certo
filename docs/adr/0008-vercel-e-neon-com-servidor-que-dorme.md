# 0008. API em contêiner na Vercel e Postgres no Neon

- Status: aceito
- Data: 2026-12-31
- Substitui: [0007](0007-hospedagem-vps-e-vercel.md)

## Contexto

O ADR 0007 escolheu uma VPS porque a Vercel não rodava Java. Isso mudou: a Vercel passou a executar imagens OCI (em beta) também no plano gratuito. A demo recebe poucas visitas, e manter um servidor ligado o mês inteiro para isso não se justifica.

## Decisão

- **API** na Vercel, em `gru1`, a partir de `api/Dockerfile.vercel`. **Postgres** no Neon. **Painel** continua estático na Vercel.
- O contêiner **dorme** depois de 5 minutos sem visitas. O painel avisa que o Spring está iniciando, em vez de parecer quebrado.
- A imagem é otimizada para partir rápido: arquivo de classes pré-carregadas (AppCDS) gerado no build, só o compilador C1 e coletor serial.
- O painel fecha a conexão SSE e para o polling quando a aba fica escondida, para não manter o servidor acordado.

## Alternativas

- **VPS (ADR 0007)**: sem partida a frio, com custo fixo. Os arquivos continuam em `infra/vps` e funcionam.
- **Google Cloud Run**: maduro e com cota gratuita, mas exige cartão e cobra o excedente. É o plano B; a mesma imagem serve.
- **Imagem nativa (GraalVM)**: partida muito menor, em troca de build lento e configuração de reflexão. Vale revisitar se a espera incomodar.

## Consequências

- O relay do outbox só trabalha com o contêiner acordado. Nada se perde: as mensagens ficam no Postgres e saem na próxima visita.
- Se a Vercel subir duas instâncias, cada uma tem o próprio caos e os próprios assinantes SSE (limitação já descrita no [ADR 0005](0005-erp-simulado-no-mesmo-processo.md)). O polling do painel cobre o aviso perdido.
- O plano gratuito tem cota mensal de CPU. Se ela acabar, a API para até a cota voltar.
