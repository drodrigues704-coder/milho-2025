# Milho 2025: monitorização por satélite

Aplicação web que segue 1 090 parcelas de milho em Portugal ao longo de 2025, com imagens Sentinel-2.

[Abrir a aplicação](https://drodrigues704-coder.github.io/milho-2025/) · [Metodologia e limites](https://drodrigues704-coder.github.io/milho-2025/metodologia.html)

![Uma parcela da Lezíria do Tejo na aplicação, com o mapa de píxeis ao centro, a evolução semanal à esquerda e a análise à direita](imagens/parcela.png)

Esta é a primeira versão da demo. Os números mostram o método e os seus limites. Não servem para decidir no campo.

## O que mostra

As parcelas têm 5 ha ou mais. Vêm de seis regiões NUTS III: Lezíria do Tejo, Alentejo Central, Baixo Alentejo, Região de Coimbra, Área Metropolitana do Porto e Cávado. Cada parcela só é comparada com as 30 de área mais parecida. Todas são da mesma região e têm o mesmo destino provável. O solo e o clima mudam demasiado de uma região para outra. A gestão também muda com a dimensão da parcela.

Para cada parcela há:

- a evolução semanal de três índices, o NDRE para o vigor, o EVI para a biomassa e o NDMI para a água na planta;
- as datas de início, pico e fim do ciclo, calculadas por limiares e por uma dupla logística;
- o destino provável do milho, silagem ou grão, pela forma como o ciclo termina;
- uma estimativa de produção, ainda sem calibração.

Pode procurar uma parcela pelo número que aparece no iSIP, com 13 algarismos.

Em 46 parcelas o mapa mostra também os píxeis de 20 m, semana a semana. Aí vê-se onde a parcela ficou mais fraca e quando isso começou.

## Como foi feito

Usei imagens Sentinel-2 L2A de 1 de abril a 30 de novembro de 2025, processadas no Google Earth Engine. A máscara de nuvens é aplicada píxel a píxel. Os valores são medianas semanais na grelha de 20 m. Uma semana só conta se pelo menos 60% da parcela tiver observação limpa. As semanas em que a parcela estava debaixo de água, junto a uma albufeira ou num campo alagado, também ficam de fora.

O resto do cálculo corre em Python. O site é estático, com JavaScript, Leaflet e Chart.js. O código de processamento não está neste repositório, mas a [página de metodologia](https://drodrigues704-coder.github.io/milho-2025/metodologia.html) explica cada regra e cada limiar.

## Validação do destino provável

Comparei o resultado com a finalidade declarada ao IFAP em 2024. Havia 687 parcelas com milho nesse ano e finalidade conhecida.

| Satélite, 2025 | Declarado silagem | Declarado grão |
|---|---:|---:|
| Silagem | 155 | 11 |
| Grão | 89 | 369 |
| Indeterminado | 25 | 38 |

Quando a aplicação diz silagem, acerta em 93% dos casos. Quando diz grão, acerta em 81%. Das silagens declaradas, só apanha 58%. A referência é do ano anterior, por isso parte das diferenças pode ser uma mudança real de destino.

## Limites conhecidos

- No Norte a regra falha mais. Em 142 parcelas declaradas como silagem, o satélite chamou grão a 49. A explicação mais provável é o corte feito ao longo de várias semanas.
- Em 399 parcelas o fim do ciclo cai numa altura sem imagens limpas. A aplicação mostra um intervalo em vez de uma data.
- A produção não foi comparada com colheitas reais.
- Não há dados de campo de 2025 para validar as datas do ciclo.

## Próximos passos

1. Decidir o destino píxel a píxel, para apanhar os cortes faseados.
2. Calibrar a produção com rendimentos medidos no campo.
3. Testar o Sentinel-1 nas semanas com nuvens.

## Contacto

Sou o Daniel Rodrigues. Os meus contactos estão na [página pessoal](https://drodrigues704-coder.github.io/). Se tiver dúvidas, críticas ao método ou dados de produção que possa partilhar, escreva-me. Também pode abrir uma questão no separador Issues deste repositório.

Tenho ainda um [estudo de uma só parcela de milho](https://github.com/drodrigues704-coder/monitorizacao-culturas-showcase), no Minho.

## Fontes e uso

- Imagens: Copernicus Sentinel-2, 2025, processadas no Google Earth Engine.
- Parcelas e finalidades declaradas: IFAP, campanhas de 2023 a 2025.
- Mapa base: Esri.
- Referências bibliográficas: no fim da [página de metodologia](https://drodrigues704-coder.github.io/milho-2025/metodologia.html#referencias).

Demonstração sem fins comerciais. Não é dada licença para reproduzir ou explorar comercialmente a metodologia. Os dados de terceiros seguem as condições das respetivas fontes.
