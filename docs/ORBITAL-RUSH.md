# Orbital Rush

## Comparação

Abra os links do README no mesmo navegador e mantenha a mesma orientação, nave, modo, circuito e intensidade do nitro. Faça uma volta de aquecimento. Compare o mesmo trecho em Arcade e depois com rivais. O contador mostra a média dos quadros por segundo e das chamadas de desenho por quadro em janelas de pelo menos um segundo. Ele mede a cena principal e a passagem do nitro, sem instrumentar o WebXR. Uma redução nas chamadas pode vir acompanhada de mais triângulos ou de shaders mais caros.

Os parâmetros `?art=classic` e `?art=rush` selecionam a arte na abertura. Acrescente `&stats=1` para habilitar a telemetria em tela. A interface, os controles e a simulação são comuns aos dois perfis.

## Implementação

- O acabamento de pista combina rugosidade, metal e relevo em uma textura procedural. Um mapa de ambiente sintético ilumina os materiais quando há suporte a alvos de renderização em ponto flutuante. Os reflexos aproximam o ambiente, sem uma segunda câmera.
- Os efeitos de atmosfera usam o shader do céu, luz direcional, névoa e nuvens calculadas na criação da pista. Os feixes são uma aproximação visual. A geometria de montanha recebe erosão e mistura de cores por altitude e inclinação.
- O planejamento dos bairros usa colapso de função de onda com semente fixa e quatro faixas de altura. A filtragem espacial posterior rejeita volumes próximos à pista. As fachadas calculam a profundidade aparente de salas por olho. O tráfego usa instâncias acima do circuito.
- As placas e anéis usam instanciamento. As armações finas das caixas distantes ficam ocultas além de 180 m. O núcleo, a disponibilidade e as colisões continuam independentes desse detalhe.
- O rastro adicional usa coordenadas locais da nave externa. O efeito de condensação é estilizado e disparado pelo nitro em movimento. O nível desligado preserva o escape básico. No headset o efeito periférico permanece separado do caminho de pós-processamento da tela.
- O minimapa em tela armazena a base do circuito e atualiza os marcadores. O painel VR usa a geometria anterior e nova pintura. A origem XR, as matrizes dos olhos, o assento, o volante, os dados da pista e a simulação de direção não foram reposicionados.

## Verificação

O arquivo `tests/orbital-rush.test.mjs` cobre afastamento do traçado, repetibilidade do gerador, materiais, descarte, resposta do controle e isolamento dos efeitos. Rode também os testes de origem, câmera, direção e céu, incluídos em `npm test`.

No navegador local com renderização por software, sete amostras dos cinco circuitos mantiveram a mesma posição e orientação do conjunto do piloto, cabine e câmera entre perfis. A simulação WebXR usou vistas a ±32 mm, cabeça a 1,73 m, deslocamento lateral de 16 cm, perda temporária de pose e recalibração a 1,11 m. Referências nominais de 1,50 m no menu e 1,28 m na cabine. A saída restaurou a origem. Esses valores são entradas e resultados do teste sintético.

No Quest físico, confirme o alinhamento sentado e em pé, girando a cabeça antes de entrar. Alterne menu e corrida, encaixe as mãos, pause, volte, percorra o looping, recupere uma queda e saia do VR. Confira o desempenho e o conforto em cada perfil. No Android, confira o reconhecimento do modelo de GameSir, os gatilhos, o áudio, a tela cheia e a pausa por desconexão.

## Reversão

Para comparar imediatamente, recarregue com `?art=classic`. Para desfazer a entrega completa, aplique `git revert` ao commit de Orbital Rush em uma cópia atualizada da main, rode as validações do projeto e publique o novo commit. A base anterior é `d953a748b34fef97ed9f11913ebe0dc034d48b2e`. Preserve alterações posteriores evitando redefinir o histórico.
