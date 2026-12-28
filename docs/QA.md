# Plano de qualidade

## Estratégia

Cada entrega combina três níveis:

1. **Automático** — testes, lint e build.
2. **Smoke test desktop** — fluxo completo no navegador com teclado e gamepad.
3. **Teste no Meta Quest 3** — WebXR, controles, cockpit, conforto e desempenho.

Uma alteração de pista ou VR não está validada somente porque compila.

## Comandos obrigatórios

```bash
npm test
npm run lint
npm run build:pages
```

### Cobertura automática atual

- Cinco circuitos medidos quanto a comprimento e separação entre segmentos.
- Magma Crown e Cloudline Metro verificadas quanto a inclinação progressiva e alinhamento dos saltos.
- Duração mínima teórica verificada para quatro voltas no limite de 600 km/h.
- Nitro sem recarga passiva e velocímetro limitado a 600 km/h.
- Reinício centralizado para limpar velocidade, nitro, volta, progresso, cronômetros e rivais.

Essas verificações reduzem regressões, mas a homologação final continua exigindo cinco corridas consecutivas e teste de conforto no Meta Quest 3.

## Matriz de plataformas

| Área | Desktop/teclado | Desktop/gamepad | Meta Quest 3 |
| --- | --- | --- | --- |
| Tela inicial | Obrigatório | Obrigatório | Visível antes do XR |
| Menus | Mouse/teclado | Analógico/botão | Raios + analógico |
| Direção | A/D e setas | Analógico | Analógico esquerdo |
| Acelerar/frear | W/S | Gatilhos | Gatilhos |
| Nitro/mapa | Teclas | Botões | Botões mapeados |
| Cockpit 3D | Espelho | Espelho | Obrigatório |
| Sessão contínua | Não aplicável | Não aplicável | Obrigatório |
| Áudio | Obrigatório | Obrigatório | Obrigatório |

## Smoke test de fluxo

- [ ] Página inicial carrega com estilos e sem erro no console.
- [ ] Jogar na tela inicia o menu de modos.
- [ ] Entrar em VR solicita sessão no Quest.
- [ ] História, Arcade e Cup permitem escolher nave e avançar.
- [ ] Todas as cinco naves podem ser selecionadas.
- [ ] Todas as pistas disponíveis podem ser selecionadas.
- [ ] Contagem mostra uma única sequência 3, 2, 1, GO.
- [ ] Corrida inicia com velocidade e nitro zerados.
- [ ] Pausa e opções funcionam.
- [ ] Chegada abre ranking final.
- [ ] Repetir ou iniciar outra corrida reinicia todo o estado.
- [ ] História bloqueia avanço fora do pódio e libera no pódio.
- [ ] “Próxima corrida” avança Helix Verge → Rift Ascent → Solar Foundry → Magma Crown → Cloudline Metro na tela e no VR.

## Regressão de pilotagem

- [ ] Soltar o acelerador reduz a velocidade até zero.
- [ ] Velocímetro exibe zero parado e não acumula entre corridas.
- [ ] Direção atravessa a largura útil em tempo compatível com ultrapassagem.
- [ ] Assistência não força a nave ao centro quando há entrada lateral.
- [ ] Frenagem tem efeito perceptível.
- [ ] Nitro consome recurso finito.
- [ ] Energia não regenera sozinha fora das áreas previstas.
- [ ] Zona lateral de recarga aumenta energia gradualmente.
- [ ] Caixas holográficas são visíveis, atravessáveis e reaparecem após o cooldown.
- [ ] Efeito de nitro não encobre a pista.
- [ ] Todas as naves em movimento exibem partículas de plasma fluindo e dissipando a partir dos escapamentos; o nitro alonga e intensifica o rastro sem soltar a chama do bocal.
- [ ] As prévias 3D de nave na tela e no VR mantêm o plasma animado e alternam visualmente entre propulsão normal e nitro.
- [ ] Rastros permanecem legíveis no Quest e não encobrem a pista no cockpit.
- [ ] O painel físico do cockpit VR mostra posição atual/total de competidores e volta atual/total ao lado do velocímetro, atualizando durante ultrapassagens e passagem pela linha de chegada.
- [ ] Cerca de 80% de cada pista possui borda aberta, claramente anunciada pela interrupção dos trilhos e pelos marcadores vermelhos, sem remover a proteção do loop.
- [ ] Sair completamente do asfalto em uma borda aberta anima a queda, ignora o escudo, desconta exatamente uma vida e restaura a nave no centro após um segundo.
- [ ] A terceira queda encerra a corrida como eliminação, enquanto a IA permanece em linhas válidas nesses setores.
- [ ] A arma e os projéteis aparecem na mão direita por padrão no Meta Quest.
- [ ] Ativar modo canhoto transfere arma e ações para a esquerda e persiste após recarregar.
- [ ] Troca rápida de lado e contravolante respondem imediatamente, sem oscilação excessiva.
- [ ] Colisão entre naves altera trajetória sem travar os veículos.
- [ ] Barreira penaliza e devolve a nave à área dirigível.
- [ ] Vácuo exige proximidade e alinhamento atrás do rival.

## Regressão de combate

- [ ] Cada caixa sorteia somente metralhadora, míssil ou escudo.
- [ ] A primeira caixa ocupa um slot vazio; com ambos cheios, a próxima substitui somente o slot ativo.
- [ ] `Q`, Y ou B direito alterna entre os dois slots.
- [ ] Metralhadora entrega exatamente 20 projéteis e aceita disparo contínuo.
- [ ] Míssil seleciona o adversário mais próximo que esteja à frente e acompanha sua linha.
- [ ] Sem alvo à frente, o míssil não é consumido.
- [ ] Escudo exibe domo discreto no desktop e no VR e absorve exatamente dois ataques.
- [ ] Ativar o escudo libera seu slot e permite usar o item do outro slot enquanto o domo permanece ativo.
- [ ] No Quest, a arma acompanha posição e rotação da mão direita e os projéteis saem da boca do cano na direção apontada.
- [ ] A origem visual do primeiro frame de cada projétil coincide com o marcador `weapon-muzzle`, sem surgir no centro do cockpit.
- [ ] Jogador e rivais começam com três vidas.
- [ ] Destruição gera explosão, remove uma vida e renasce após um segundo.
- [ ] Nave fica temporariamente invulnerável após renascer.
- [ ] A terceira destruição encerra a corrida do jogador ou elimina o rival.
- [ ] Trocar pista ou reiniciar limpa armas, munição, escudo, vidas, projéteis e cooldowns.
- [ ] `E/F`, botão B do gamepad e gatilho direito do Quest usam a arma sem interferir em nitro ou pausa.

## Regressão de IA e ranking

- [ ] Oponentes largam e completam voltas.
- [ ] Posição usa volta e progresso, não somente distância instantânea.
- [ ] Minimap mostra jogador e todos os oponentes.
- [ ] Ranking final coincide com a ordem de chegada.
- [ ] IA não atravessa lacunas ou paredes de forma sistemática.
- [ ] Um jogador competente consegue disputar primeiro lugar.
- [ ] Pódio não é automático sem pilotagem adequada.
- [ ] Rival da história está presente no evento correto.

## Validação de pista

Aplicar a cada circuito novo ou alterado:

- [ ] Comprimento mínimo de 3,5 km.
- [ ] Largura-base de 48 unidades, salvo exceção documentada.
- [ ] Curva fecha sem degrau ou distorção de largura.
- [ ] Não existem vértices em V.
- [ ] Segmentos próximos mantêm separação horizontal/vertical segura.
- [ ] Túneis não atravessam outras partes da pista.
- [ ] Nenhum bloco decorativo entra na área dirigível.
- [ ] Subidas e descidas têm transições progressivas.
- [ ] Saltos possuem decolagem, vão e recepção alinhados.
- [ ] IA completa ao menos três corridas sem recuperação anormal.
- [ ] Minimap representa exatamente o circuito.
- [ ] Linha de chegada contabiliza uma volta apenas.
- [ ] Identidade visual é diferente das demais pistas.
- [ ] Corrida padrão dura aproximadamente 2 a 4 minutos.
- [ ] Loops verticais mantêm orientação contínua, folga 3D e cockpit estável no headset.

## Regressão visual das naves

- [ ] Modelo da seleção corresponde ao modelo da corrida.
- [ ] Jogador e oponentes possuem silhuetas distinguíveis.
- [ ] Cada nave possui cores, cockpit e carenagem próprios.
- [ ] Propulsores reagem à aceleração.
- [ ] Nitro possui estado visual próprio.
- [ ] Nenhuma geometria cobre grande parte da visão ou fica sem acabamento.
- [ ] Materiais não aparecem pretos por ausência de luz ou normais incorretas.

## Áudio

- [ ] Música começa somente após interação do usuário.
- [ ] Música repete sem criar camadas duplicadas.
- [ ] Motor varia com aceleração e velocidade sem volume excessivo.
- [ ] Nitro possui som distinto.
- [ ] Contagem, impacto e chegada são audíveis.
- [ ] Geral, música e SFX podem ser zerados separadamente.
- [ ] Preferências persistem após recarregar a página.
- [ ] Ausência do MP3 não impede o jogo de iniciar.

## GitHub Pages

- [ ] `build:pages` gera `dist/client`.
- [ ] HTML usa o prefixo `/f-zone-vr`.
- [ ] JavaScript e CSS carregam sem 404.
- [ ] Após tocar no menu, ouvir a faixa inicial. Em cada largada, verificar a mudança para a trilha do circuito. Pausar deve baixar o volume e voltar ao menu deve recuperar a faixa inicial.
- [ ] URL pública abre a tela estilizada, não HTML cru.
- [ ] Site público oferece WebXR no Meta Quest Browser.
- [ ] Uma corrida completa funciona na versão publicada.

## Registro de defeitos

Um bug deve incluir:

- versão/commit e URL testada;
- plataforma e método de entrada;
- modo, nave e pista;
- passos mínimos para reproduzir;
- comportamento observado e esperado;
- imagem ou vídeo quando visual/VR;
- frequência: sempre, intermitente ou uma vez.
