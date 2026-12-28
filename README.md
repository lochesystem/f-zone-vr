# F-Zone VR

Jogo original de corrida antigravitacional para navegador e Meta Quest 3. Pilote máquinas futuristas em circuitos aéreos extensos, dispute posição com rivais, administre energia e nitro e conclua toda a jornada — dos menus ao pódio — dentro do VR.

**Jogar:** <https://lochesystem.github.io/f-zone-vr/>

> Protótipo independente inspirado por clássicos de corrida futurista. O projeto não é afiliado a outras franquias ou fabricantes de jogos.

## Estado atual

- Corrida em navegador desktop e WebXR no Meta Quest 3.
- Sessão VR contínua com menus espaciais e ponteiros dos dois controles.
- Cinco naves com atributos, silhuetas e cockpits próprios.
- Cinco modelos GLB com turbinas animadas no hangar, na corrida e nos rivais. O cockpit em VR mantém a câmera e os instrumentos independentes do casco.
- Cinco circuitos longos, com quatro voltas, saltos, elevação e setores magnéticos.
- Seleção de pista com turntable 3D produzido pela geometria real do percurso, inclusive no VR.
- Modos História, Arcade e Cup; a História percorre as cinco pistas em ordem até Cloudline Metro e VS está planejado.
- História e Cup com 19 rivais em cinco filas, colisão entre naves, vácuo, barreiras e ranking.
- Nitro finito e áreas laterais de recarga.
- Cerca de 80% de todas as pistas possui borda aberta: sair do asfalto provoca uma queda, consome uma vida e restaura a nave após um segundo.
- Arma na mão direita por padrão, com modo canhoto persistente disponível nas opções da tela e do VR.
- Rastros animados de plasma nos escapamentos, com partículas que fluem e se dissipam; durante o nitro, o fluxo fica mais longo, luminoso e turbulento.
- Caixas holográficas com metralhadora, míssil teleguiado e escudo; combate com cinco vidas no História e três nos demais modos, com renascimento.
- Minimapa com oponentes, cronômetro, posição e resultado final.
- Música, motor procedural, efeitos e mix independente de volumes.
- Deploy automático no GitHub Pages.

## Circuitos

| Pista | Extensão | Identidade |
| --- | ---: | --- |
| Helix Verge | 3,61 km | Cidade orbital noturna, lacunas aéreas e magnetismo em ciano/magenta. |
| Rift Ascent | 5,20 km | Cordilheira sob aurora, rampas íngremes, dois saltos e curvas magnéticas moderadas. |
| Solar Foundry | 6,60 km | Forja solar diurna, traçado recortado, dutos térmicos e duas pontes de reator. |
| Magma Crown | 6,13 km | Caldeira vulcânica, lago de lava, descida obsidiana e plataformas de resfriamento. |
| Cloudline Metro | 7,57 km | Metrópole diurna acima das nuvens, grandes retas, aerovias e um loop vertical completo. |

Novas pistas precisam seguir as [regras obrigatórias de geometria, conforto e identidade](docs/TRACK-DESIGN.md).

## Naves

| Nave | Estilo | Destaque |
| --- | --- | --- |
| Astra V9 | Equilibrada | Boa resposta em todas as situações. |
| Kestrel RX | Ágil | Aceleração e controle lateral. |
| Titan Forge | Pesada | Velocidade final e estrutura. |
| Pulse Wraith | Impulso | Maior potencial de boost. |
| Vanta Grip | Técnica | Precisão e aderência. |

## Controles

| Ação | Teclado | Gamepad | Meta Quest |
| --- | --- | --- | --- |
| Direção | A/D ou setas | Analógico esquerdo | Analógico esquerdo |
| Acelerar | W ou ↑ | Gatilho direito | Empunhadura direita |
| Frear | S ou ↓ | Gatilho esquerdo | Gatilho esquerdo |
| Nitro | Shift ou Espaço | A / ombro direito | A direito |
| Usar/mirar arma | E ou F | B / botão direito | Apontar a mão direita e apertar o gatilho |
| Trocar slot | Q | Y | B direito |
| Mapa | M | Y / Menu | Botão esquerdo configurado |
| Pausa | Esc | Menu | Menu/voltar |
| Menu VR | — | — | Apontar e apertar o gatilho |

## Rodar localmente

Requer Node.js 22.13 ou superior.

```bash
npm install
npm run dev
```

Abra `http://localhost:3000/`. O modo WebXR imersivo deve ser validado na URL HTTPS publicada pelo GitHub Pages.

## Validar

```bash
npm test
npm run lint
npm run build:pages
```

O build estático do Pages é gerado em `dist/client` com o prefixo `/f-zone-vr`.

## Documentação

A [central de documentação](docs/README.md) explica como manter os documentos sincronizados.

- [Game Design Document](docs/GDD.md) — visão, pilares, modos, naves, pistas, progressão e critérios de qualidade.
- [Design técnico](docs/TECHNICAL-DESIGN.md) — arquitetura, estado, Three.js, WebXR, áudio e desempenho.
- [Experiência VR](docs/VR-UX.md) — controles espaciais, cockpit, HUD e conforto.
- [Regras para pistas](docs/TRACK-DESIGN.md) — restrições que toda pista nova deve cumprir.
- [Plano de QA](docs/QA.md) — smoke tests e regressão em desktop, gamepad e Quest.
- [Release e publicação](docs/RELEASE.md) — build, GitHub Pages, checklist e rollback.
- [Decisões](docs/DECISIONS.md) — escolhas de produto e engenharia que não devem se perder.
- [Roadmap](docs/ROADMAP.md) — prioridades e próximos marcos.

## Estrutura principal

```text
app/game/
  FZoneGame.tsx    fluxo, telas e integração
  engine.ts        Three.js, WebXR, corrida, IA e cockpit
  game-data.ts     modos, naves, rivais e campanha
  track-data.ts    circuitos, setores e temas
  track-preview.ts miniaturas 3D derivadas dos circuitos reais
  mechanics.ts     entrada e velocidade
  combat.ts        armas, vidas, escudo e regras determinísticas de dano
  audio.ts         música, motor e efeitos
docs/              design, arquitetura, QA e operação
public/audio/      música de fundo
```

## Publicação

Todo merge em `main` executa `.github/workflows/pages.yml` e atualiza o GitHub Pages. Consulte o [guia de release](docs/RELEASE.md) antes de publicar mudanças de pista, pilotagem ou VR.
# Atualização de estabilidade — setembro de 2026

Direção com ângulo relativo ao traçado, inércia e contravolante; resistência reduz perda de velocidade e deslocamento em colisões. Rivais também podem perder vidas por queda. Tiros VR verificam o segmento percorrido entre quadros. Menus VR usam áreas clicáveis compatíveis com os cartões visuais, incluindo as cinco pistas e opções de mão dominante.

Referências para os novos modelos: [cinco naves em três vistas](assets/concepts/ships-v1/README.md). Cada nave carrega `public/models/<id>.glb` com Y para cima e frente em −Z. A forma procedural fica disponível durante o carregamento ou em caso de falha.

Para comparar, abra a [frota anterior](https://lochesystem.github.io/f-zone-vr/?fleet=classic), com os modelos antigos da [Astra](docs/ASTRA-GLB.md) e da [Pulse](docs/PULSE-GLB.md) e as outras três naves procedurais. O parâmetro é independente da opção de cenário e vale apenas para o endereço aberto.

## Jogar sem headset

Escolha **Jogar na tela** para usar a câmera externa de perseguição: nave completa, visão da pista à frente e campo de visão gradual com velocidade/nitro. Teclado e gamepad continuam disponíveis. O modo VR mantém o cockpit e o rastreamento de cabeça/controles; entrar ou sair do VR troca automaticamente a câmera.

## Prévia visual Orbital Dusk — Helix Verge

O trecho entre 9,5% e 16,5% da volta, na subida antes do primeiro salto, demonstra laterais metálicas com espessura, juntas de expansão, filetes ciano e pilares. A Helix recebe céu de pôr do sol e uma camada de prédios distantes. As novas peças são decorativas: curva, saltos, áreas de energia e regras de colisão permanecem iguais. Prédios e pilares usam geometria instanciada; testes verificam afastamento de outros trechos do circuito. Aparência e desempenho ainda precisam de avaliação no Quest antes de expandir o acabamento.

### Refinamento visual da Helix

O acabamento foi ampliado ao circuito, respeitando os dois saltos: painelização do piso com textura procedural pequena, marcações direcionais, filetes nas bordas e laterais estruturais. O horizonte agora tem fachadas com janelas, torres escalonadas e antenas. Capturas comparáveis pela câmera de corrida e por uma vista geral foram usadas para revisar o resultado. O rastreamento VR e as regras de pilotagem não foram alterados; desempenho físico no Quest ainda requer avaliação.

## Nitidez no Meta Quest

O antialiasing fica ativo também no Quest. Em **Opções → Nitidez no VR**, há três perfis salvos no dispositivo:

| Perfil | Escala da resolução XR recomendada | Foveação |
| --- | --- | --- |
| Desempenho | 0,90 | 0,55 |
| Equilibrado (padrão) | 1,00 | 0,25 |
| Mais nítido | 1,15 | 0,10 |

A versão anterior usava escala 0,78, foveação 0,90 e desativava o antialiasing no Quest. A nova configuração prioriza nitidez e redução de serrilhado, com custo de renderização maior. Se houver perda de fluidez, selecione Desempenho. A foveação pode mudar durante a sessão; a resolução só entra em vigor ao sair e entrar novamente no VR. O menu mostra “reentrar” quando existe alteração de resolução pendente. Essas configurações não mudam a calibração de altura nem as matrizes das câmeras dos olhos.

O Three.js usa quatro amostras MSAA no caminho XR Projection Layers quando o contexto fornece antialiasing; no caminho XRWebGLLayer a solicitação é repassada ao runtime. A disponibilidade efetiva depende do navegador/headset. Testes verificam persistência, troca de perfil, resolução adiada até nova sessão e áreas clicáveis do menu. A nitidez percebida e a taxa de quadros precisam de avaliação física no Quest.

### Efeito do nitro

Em **Opções → Efeito do nitro**, escolha **Desligado**, **Leve** (padrão) ou **Médio**. A preferência é salva no dispositivo e aplicada imediatamente, também pelo menu VR.

Na tela, o nitro aplica blur radial progressivo nas bordas, preservando o centro, a nave e o HUD. Leve usa deslocamento radial máximo de 0,012 e cinco amostras; Médio usa 0,024 e sete. O efeito acompanha a ativação e desaparece suavemente ao soltar o nitro, sem acumular imagens de frames anteriores.

No VR, o blur de tela fica desativado: vinte rastros periféricos translúcidos em uma malha instanciada indicam a aceleração sem desfocar a visão central nem alterar as câmeras dos olhos. Os rastros respeitam a profundidade do cockpit. A validação automatizada e a renderização monocular não substituem o teste de conforto e desempenho no Quest.


### Interface de competição

A interface usa superfícies de grafite, branco quente e vermelho alaranjado para seleção. Os menus de início, modos, naves, circuitos, pausa, opções e resultados compartilham essa hierarquia. Naves e circuitos continuam usando seus modelos e traçados reais.

Na corrida em tela, posição e volta ocupam os cantos superiores; velocidade e nitro ficam no canto inferior direito, minimapa à esquerda e armas/vidas embaixo. O HUD de tela não é desenhado enquanto uma sessão VR está ativa. As opções têm categorias Áudio, Vídeo e Controles, navegação por teclado e fechamento com Escape.

No Quest, os instrumentos permanecem nos mesmos suportes físicos. As texturas de painel e mapa usam números maiores e menos linhas finas; os menus imersivos usam o mesmo contraste, com desenho e seleção derivados de `menuCardLayout`. A revisão em primeira pessoa é monocular e não substitui a validação de conforto, leitura estéreo e desempenho no headset.


### Canhões da nave e volante VR

As armas ofensivas disparam de dois canhões frontais alternados, tanto na tela quanto no VR. A direção inicial acompanha a nave; a posição da cabeça e dos controladores não altera o disparo. Mísseis procuram um rival no cone à frente e continuam teleguiados. Escudo, slots e munição mantêm suas regras.

As representações dos controladores são luvas de piloto, montadas no espaço de pegada do WebXR. Os raios de seleção ficam restritos aos menus. O gatilho dobra o indicador, a pegada lateral fecha os outros três dedos e o polegar reage ao analógico e aos botões. A animação usa os sinais dos controles, sem rastreamento óptico dos dedos. No volante, a luva mantém a pegada mesmo com os dedos relaxados. O cotovelo é estimado a partir da posição do punho e do ombro virtual.

No Quest, já durante a contagem regressiva, aproxime cada controle da manopla do mesmo lado. Quando o anel ficar branco, clique no analógico dessa mão para encaixar a luva. O anel assume a cor da nave. Gire uma ou as duas mãos em arco ao redor do centro do volante. A mão virtual acompanha o aro e permanece encaixada mesmo ao soltar o botão ou variar a distância da mão física. Outro clique solta. A pegada da mão dominante acelera sempre; o gatilho da outra mão freia. O gatilho dominante dispara e o botão inferior ativa o nitro. Sem mãos encaixadas, o analógico da mão não dominante dirige e gira o volante. A inclinação da cabine e do casco usa a mesma entrada do quadro atual. Para pausar, pressione X + Y juntos (A + B no modo canhoto). O modo canhoto troca os comandos de ação, sem trocar a posição física das mãos.

O encaixe exige proximidade e um novo clique, usa limites de giro, libera ao perder rastreamento e não altera a origem VR. Há testes de giro com uma e duas mãos, transferência, desconexão e equivalência entre 72/120 Hz. Ainda é necessário conferir alcance, sensação de pegada e conforto no Quest físico.


O centro do volante é preservado mesmo ao mover as mãos além do limite visual de giro. A leitura usa uma referência estável no rig do piloto; as animações de inclinação, guinada e deslocamento do cockpit não entram no cálculo de esterço. Testes cobrem retornos repetidos ao centro após esterço máximo nos dois sentidos, com uma ou duas mãos.


O conjunto da nave e do cockpit fica 10 cm mais alto em relação ao piloto para melhorar o alcance do volante. Volante, instrumentos, casco e canhões compartilham esse deslocamento, assim como a referência neutra de encaixe. A câmera, a altura da cabeça e a origem de rastreamento VR permanecem nas mesmas posições.


### Cenários dos demais circuitos

Rift Ascent recebeu um panorama frio, relevo nevado e observatórios; Solar Foundry, arquitetura industrial com fundações e equipamentos; Magma Crown, relevo basáltico, lava com crostas e plataformas apoiadas; Cloudline Metro, fachadas e bases metropolitanas sob um céu em camadas. As quatro pistas usam piso texturizado, juntas de expansão, laterais estruturais e pilares com verificação de afastamento de outros trechos.

Os traçados, saltos, bordas abertas, zonas de recarga e loop vertical mantêm seus dados originais. As texturas são pequenas e geradas localmente com mipmaps; objetos opacos estáticos são agrupados, mantendo transparências e o céu separados. O céu acompanha a posição dos olhos sem alterar matrizes de câmera. A revisão visual inclui dois pontos da corrida por pista, visão de perseguição, primeira pessoa monocular e vista geral; ainda é necessário testar a fluidez no Quest físico.

## Orbital Rush

- [Cenário novo com medidor](https://lochesystem.github.io/f-zone-vr/?art=rush&stats=1)
- [Cenário clássico com medidor](https://lochesystem.github.io/f-zone-vr/?art=classic&stats=1)

Em **Jogar na tela**, use o botão **Tela cheia** para solicitar paisagem em navegadores compatíveis. Se o bloqueio não for aceito, gire o aparelho. No Android, conecte o controle em modo padrão e pressione um botão com a página em foco. A primeira interação por toque pode ser necessária para o áudio. O modo em tela requer controle ou teclado para pilotar.

O direcional ou analógico percorre os itens. A confirma, B volta e Start avança para a confirmação disponível. Nas listas de naves e pistas, A leva ao botão de confirmação. Na corrida, use o analógico esquerdo para dirigir, RT para acelerar, LT para frear, A ou RB para nitro, X ou B para disparar, Y para trocar de arma, View para o mapa e Start para pausa e retomada. O navegador deve expor o mapeamento padrão da Gamepad API.

Em **Opções → Vídeo**, o medidor vale para a sessão em tela. A preferência de cenário é aplicada ao reabrir o jogo. O parâmetro de URL tem prioridade sobre a preferência salva. Consulte [comparação e reversão](docs/ORBITAL-RUSH.md).

### Pistas e câmera de perseguição

O piso, o acabamento lateral, as proteções e a miniatura compartilham as mesmas seções transversais. A subdivisão acompanha a curvatura das duas bordas e inclui os limites dos saltos. Os túneis magnéticos usam perfis específicos por circuito e duas malhas por galeria. As bordas abertas continuam sem barreiras físicas.

Na tela em paisagem, a câmera acompanha a nave a 7,95 m atrás e 4,65 m acima da referência de pilotagem. A velocidade e o nitro alteram o campo de visão de 62° até 66°. A inclinação acompanha a faixa ocupada pela nave. No modo VR, a pose continua sob controle do WebXR.

### Interior em Blender

A cabine VR usa o modelo `public/models/cockpit.glb`. A célula, o assoalho e o painel são comuns. Cada nave seleciona sua armação e acabamento. O eixo móvel e a coluna fixa compartilham o pivô do volante, enquanto a origem do headset e a referência de leitura dos controles ficam independentes. O mostrador esquerdo indica o ângulo do volante, a aceleração e o freio.

Para regenerar o modelo com Blender 4.3, execute `blender -b -t 4 -P scripts/build-cockpit.py` na raiz. A variável opcional `FZONE_BLEND` aceita um caminho absoluto para salvar a cena editável antes de combinar as peças. Ao alterar a geometria, mantenha as medidas dos instrumentos e da coluna em sincronia com `ASTRA_DISPLAYS` e `WHEEL_POSE`. O jogo carrega a cabine ao entrar em VR e conserva a versão simples se o download falhar.

### Pelotão de 20 e menus no Quest

História e Cup incluem o jogador e outros 19 pilotos, distribuídos pelos cinco modelos. Os dois adversários da frente podem usar nitro para ultrapassar. O grupo mais lento volta a aparecer quando os líderes dão uma volta de vantagem. Os modelos distantes usam uma malha simplificada e os efeitos de propulsão ficam restritos às naves próximas. O Arcade continua solo.

No História, cada prova começa com cinco vidas. Os rivais evitam fechar a linha do jogador e compartilham um intervalo entre disparos contra ele. Esse intervalo aumenta em provas mais longas. A partir da segunda volta, quem cruza a linha sem escudo recebe uma carga. As quedas continuam custando uma vida, mesmo com escudo.

No VR, aponte e use o gatilho ou selecione com o analógico e confirme com A. Em Opções, use cima e baixo para navegar e esquerda e direita para ajustar. B volta. O menu de pausa mostra posição, volta e tempo da prova.
