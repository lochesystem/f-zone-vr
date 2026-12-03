# Orbital Dusk — panorama do céu

Asset gerado com a ferramenta de imagens integrada e codificado em JPEG sem alterar a composição. Arquivo consumido pelo jogo: `public/textures/helix-orbital-dusk-v1.jpg` (1774 × 887, cerca de 133 KiB). É uma textura de céu, sem geometria de cidade embutida.

## Direção e integração

Panorama equiretangular 2:1 de pôr do sol, nuvens douradas/coral, azul-petróleo no zênite, horizonte quente e atmosfera difusa na metade inferior. Sol e iluminação direcional compartilham o mesmo azimute. A esfera acompanha a posição da câmera, preservando orientação e rastreamento do headset. A imagem recebe suavização na emenda e nos polos pelo material. Não usa nuvens volumétricas, reflexos de ambiente em tempo real ou pós-processamento adicional.

A textura é carregada apenas na Helix Verge; o degradê permanece como fallback durante carregamento/falha. O mapa é liberado ao trocar de pista ou destruir o jogo. As outras pistas restauram sua iluminação original.

## Prompt do asset

Use case: stylized-concept. Asset type: production-ready seamless 360 degree equirectangular SKY PANORAMA texture for a 3D futuristic racing game, 2:1 aspect ratio, ideally 2048x1024 or higher. Pure sky only, no terrain, no water, no mountains, no buildings, no objects, no spacecraft, no typography. Correct latitude-longitude spherical projection: horizon exactly across the middle height, zenith at top edge, nadir at bottom edge. Upper hemisphere: deep petrol blue overhead transitioning to luminous pale warm amber and peach at horizon, elegant long layered cirrus and scattered soft cumulus clouds with richly sculpted volume and warm gold / coral underlit edges. One small defined warm golden sunset sun at azimuth center of image and about 7 degrees above horizon; gentle halo, no blinding overexposure. Warm light strongest in center, darker muted mauve clouds in opposite direction at left/right edges. Lower hemisphere below the horizon should be diffuse subdued hazy blue-grey atmosphere without clouds, ground, or any scene, suitable for hidden underside behind 3D game terrain. Premium art-directed naturalistic game sky, sophisticated subtle colors, realistic depth and cloud detail, no extreme HDR contrast, no fantasy planets, no stars. CRITICAL: the extreme left and right edges represent the SAME azimuth and MUST match seamlessly in cloud contours, sky hue and brightness; keep cloud structure away from the last 5% on either edge with identical gentle muted atmospheric color. Top and bottom edges must be almost uniform in color without directional features, avoiding pinching at the spherical poles. Produce ONLY the flat unframed panorama texture, no mockup, no cube cross layout, no labels.

## Validação

Testes verificam formato, proporção e orçamento de tamanho do asset, alinhamento do azimute solar e independência do céu em relação à orientação da câmera. Capturas reais revisam largada, subida, descida, panorama, emenda e direção do sol. Desempenho e conforto físicos no Meta Quest ainda dependem de teste no aparelho.

## Correção da câmera WebXR

O callback do céu deve ler a translação de `camera.matrixWorld` sem chamar `getWorldPosition()` ou atualizar a câmera. As câmeras de cada olho fornecidas pelo Three.js não têm pai; recalcular suas matrizes no callback elimina a transformação do veículo/origem XR e coloca a visão novamente perto do chão físico. O teste de regressão reproduz as matrizes locais e globais distintas dos dois olhos, no menu e no cockpit, sentado e em pé.
