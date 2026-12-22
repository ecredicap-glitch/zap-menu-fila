# Mesas e Pix: revisão e plano

## Decisões

Pedidos por mesa e QR Codes avançam agora. O serviço de Pix ainda não foi escolhido; a confirmação automática fica pendente, mantendo o Pix atual com conferência manual da loja.

## Revisão da proposta recebida

O código de pagamento não pode ser aplicado como está: o comentário promete verificar assinatura, mas o código não verifica nenhuma. Ele marca como pago qualquer notificação que contenha um identificador, sem consultar o serviço, conferir valor, moeda ou conta recebedora. `eventType` não é utilizado. A consulta por `gateway_charge_id` pressupõe uma estrutura que não foi confirmada na base real. As gravações do pagamento e do histórico são separadas, ignoram alguns erros e podem produzir inconsistências ou duplicações. Também retorna o identificador privado do pedido a um chamador externo. `confirmed` significa confirmado, não em preparo.

A proposta de mesa lê `window` na renderização e não valida o parâmetro. Não basta modificar o carrinho: o servidor, a persistência, o painel e o acompanhamento precisam reconhecer a mesa. O identificador do reenvio deve permanecer estável até a confirmação, em vez de gerar um novo a cada tentativa.

O QR externo proposto enviaria os links a um terceiro. A versão preparada gera os códigos localmente com a biblioteca já instalada, sem esse envio. Não usa o domínio fictício filapronta.app; o responsável informa o endereço real publicado antes da impressão.

## Plano em ordem de execução

1. Validar mesa de 1 a 999, preservando o número do link, como `04`. Aceitar `mesa` e o alias `table`; mesa inválida impede o pedido. Links de mesa não oferecem entrega nem retirada.
2. Aplicar a alteração aditiva e a criação atômica em `docs/mesas-pendente.sql`. Manter preços, adicionais, pagamento, idempotência e fila atuais. Reenvios não podem trocar a mesa do pedido original.
3. Mostrar mesa no painel e acompanhamento. Consumo local termina em servido, sem etapa de saída para entrega.
4. Disponibilizar a seção Mesas & QR Codes no painel: endereço público real, quantidade de 1 a 100 por geração, códigos locais e impressão A4. O endereço da prévia não é indicado para placas de clientes.
5. Verificar criação real, reenvio, valor, fila, isolamento entre lojas e atualização de status após a conexão do Lovable Cloud voltar.
6. Depois da escolha do serviço Pix, implementar criação de cobrança pelo servidor e vínculo único entre conta da loja, cobrança e pedido.
7. Usar a verificação oficial daquele serviço nas notificações, consultar a cobrança autenticada e conferir conta, valor, moeda e situação realmente paga. Gravar pagamento, auditoria e eventual transição permitida em uma transação idempotente. Não ressuscitar pedidos cancelados nem regredir etapas. Não devolver dados privados.
8. Testar assinatura inválida, evento não pago, valor divergente, conta errada, repetição, concorrência, cancelamento e pagamento verdadeiro antes de ativar.

## Situação verificada nesta solicitação

A consulta da base real falhou e a tentativa de alteração foi recusada por indisponibilidade da conexão do projeto. A ferramenta reverteu os arquivos e a alteração: nenhuma mudança de mesas foi aplicada à base. A aplicação foi preparada para a função de mesas; se ela ainda não existir, o servidor retorna indisponibilidade em vez de gravar o pedido como retirada. Pedidos comuns continuam usando a função original.

Não há serviço de Pix escolhido ou credenciais de pagamento entre os nomes de segredos consultados. Nenhuma confirmação automática nem cobrança real foi ativada. A revisão da estrutura usa o código e as migrações do repositório; não confirma o estado atual da base inacessível.

## Detalhes técnicos

`table_number` é um campo opcional em `orders`. Para não alterar o enum existente de entrega/retirada nem quebrar integrações antigas, a persistência mantém `pickup` nos pedidos sem entrega e identifica consumo local pela mesa. O contrato público expõe `dine_in`. A função `create_table_order`, exclusiva do servidor, chama a criação atual e associa a mesa na mesma transação. Os leitores toleram a ausência da coluna antes da aplicação da alteração, sem editar tipos gerados à mão.