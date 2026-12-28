# Graph Report - simulacao  (2026-12-27)

## Corpus Check
- 258 files · ~220,821 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2186 nodes · 4772 edges · 118 communities (109 shown, 9 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 153 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Clima e expansão interestelar
- Tipos da simulação
- Renderização de planetas
- Testes de GPU
- Evolução visual automatizada
- Relatórios do laboratório
- Testes da galáxia
- Controles do globo
- Ejeção e meteoros
- Detritos e impactos
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- Câmera galáctica
- Animação da gênese
- Corpos e rótulos
- Testes de detritos
- Materiais planetários
- Unidades e encontros
- Simulação e calendário
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- Observatório e globo
- Catálogo galáctico
- Disco e estrelas
- Testes de rotação
- Motor local
- Diagnóstico de desempenho
- Cinema de impactos
- Responsabilidades e rótulos
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- Prévias pós-impacto
- Modelo estelar
- Movimento galáctico
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- Catálogos e ejeções
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- Órbitas e vetores
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- Montagem para navegador
- Geração de superfícies
- Integração contínua
- Mapas de superfície
- Controles planetários
- Shaders planetários
- Versão portátil
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- Prévias planetárias
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- Texturas offline
- Gravidade estelar
- Terreno e gigantes
- Nuvens terrestres
- Meteoros sucessivos
- Publicação do simulador
- Validação de cenários
- Interface de civilizações
- Projeção da cena
- Seleção de corpos
- Choque de nuvens
- Testes da gênese
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- Relógio da interface
- Interface de comparação
- Testes no navegador
- Conservação física
- Sucessão ecológica
- Cores e coordenadas
- Início de impactos
- Captura da gênese
- Prévia de detritos
- Evolução prolongada
- Superfície estelar
- Testes de comparação
- Iluminação na GPU
- Comparação de trajetórias
- Criação de corpos
- Buraco negro
- Prévia de fratura
- Pluma de impacto
- Fusão de superfícies
- Inicialização e estilos
- Superfície pós-impacto
- Composição visual
- Pluma de contato
- Verificação gráfica
- Configuração Prettier
- Pós-impacto na GPU
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica

## God Nodes (most connected - your core abstractions)
1. `ease01()` - 46 edges
2. `PlanetRenderer` - 44 edges
3. `getPlanetRenderer()` - 43 edges
4. `startApplication()` - 41 edges
5. `renderGlobe()` - 37 edges
6. `randomImpact()` - 37 edges
7. `KM_PER_AU` - 32 edges
8. `degreesToRadians()` - 29 edges
9. `dot3()` - 29 edges
10. `drawImpactOverlay()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `decodeEarth()` --calls--> `decode()`  [EXTRACTED]
  tests/gpu-render.cjs → tools/png.cjs
- `loadSurface()` --calls--> `decode()`  [EXTRACTED]
  tests/gpu-render.cjs → tools/png.cjs
- `buildOffline()` --calls--> `buildBrowserSources()`  [EXTRACTED]
  build_offline.cjs → tools/browser-sources.cjs

## Import Cycles
- None detected.

## Communities (118 total, 9 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.06
Nodes (96): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, GRAVITATIONAL_CONSTANT_SI, SOLAR_MASS_KG, STEFAN_BOLTZMANN_SI (+88 more)

### Community 1 - "Tipos da simulação"
Cohesion: 0.06
Nodes (57): diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact(), downrange(), heatAfterTide() (+49 more)

### Community 2 - "Renderização de planetas"
Cohesion: 0.06
Nodes (16): loadTextureDetail(), getPlanetAssets(), drawDebrisStreams(), loadEarthPixels(), PlanetRenderer, profiles, projectileImage(), createProgram() (+8 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (47): airBody, airEffect, airEvent, airSim, airView, atlasContext, canvas, closeView (+39 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.07
Nodes (10): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+2 more)

### Community 5 - "Relatórios do laboratório"
Cohesion: 0.08
Nodes (34): radiansToDegrees(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint() (+26 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "Ejeção e meteoros"
Cohesion: 0.17
Nodes (31): getLabProfiles(), contactView(), drawContactSpray(), spheroidDepth(), giantShard(), diskPlayback(), shortArc(), clipToHorizon() (+23 more)

### Community 9 - "Detritos e impactos"
Cohesion: 0.17
Nodes (33): getCollisions(), condensationAngles, condensationOffset(), condensationShares, DEBRIS_GRAINS, debrisAccretion(), debrisFlight(), debrisGrain() (+25 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.17
Nodes (31): pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+23 more)

### Community 11 - "Testes do renderizador"
Cohesion: 0.05
Nodes (33): assert, calls, canvas, constants, contextEvents, crop, crops, deformed (+25 more)

### Community 12 - "Teste visual de detritos"
Cohesion: 0.06
Nodes (28): accreting, assert, body, cold, contacts, context, crust, datedImpact (+20 more)

### Community 13 - "Configuração do projeto"
Cohesion: 0.07
Nodes (32): devDependencies, eslint@10.17.0, globals@17.15.1, knip@6.57.0, playwright-core@1.66.1, prettier@3.10.3, rollup@4.71.1, typescript@5.9.3 (+24 more)

### Community 14 - "Testes interestelares"
Cohesion: 0.06
Nodes (29): assert, c, colony, combined, completed, copy, ctx, destination (+21 more)

### Community 15 - "Câmera galáctica"
Cohesion: 0.13
Nodes (12): createCamera(), createProjection(), focus(), orbit(), overview(), pan(), releaseFocus(), updateCamera() (+4 more)

### Community 16 - "Animação da gênese"
Cohesion: 0.19
Nodes (22): auPerDayToKmPerSecond(), contactClipSeconds, createGenesis(), cameraMode(), close(), fail(), openCinema(), rate() (+14 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.16
Nodes (22): breakupDays(), projectedBodyRadius(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+14 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "Materiais planetários"
Cohesion: 0.07
Nodes (27): atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL], weatherCoordinate() [GLSL], giantWave() [GLSL] (+19 more)

### Community 20 - "Unidades e encontros"
Cohesion: 0.17
Nodes (15): launchCollision(), launchDemoImpact(), releaseMoons(), copy(), normal, simulateEncounter(), tangent, degreesToRadians() (+7 more)

### Community 21 - "Simulação e calendário"
Cohesion: 0.13
Nodes (20): MILLISECONDS_PER_DAY, application, createGalaxyRenderer(), createGenesis(), createLab(), createPlanetRenderer(), startApplication(), formatSimulationDate() (+12 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.21
Nodes (21): getLab(), blendView(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), contactBounds(), globeExtent() (+13 more)

### Community 23 - "Pesquisa no laboratório"
Cohesion: 0.09
Nodes (24): act(), assert, baseline, body(), cold, context, deliverMarsCO2(), E (+16 more)

### Community 24 - "Regiões do céu"
Cohesion: 0.13
Nodes (20): bakeSky(), bakeSpiral(), drawBackdrop(), drawDistantGalaxies(), drawStarfield(), prepareSky(), localSky, skyProfile() (+12 more)

### Community 25 - "Testes de colisões"
Cohesion: 0.08
Nodes (20): afterContact, assert, body(), distanceAtLaunch, earth, env, fs, grazing (+12 more)

### Community 26 - "Tempo compartilhado"
Cohesion: 0.08
Nodes (21): assert, circular, E, emptySaved, env, escape, fs, futureDate (+13 more)

### Community 27 - "Testes estelares"
Cohesion: 0.08
Nodes (22): assert, beforeShot, created, earth(), env, expanded, extra, flux() (+14 more)

### Community 28 - "Observatório e globo"
Cohesion: 0.16
Nodes (20): createGlobeControls(), getPlanetRenderer(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite(), openObservatory(), renderSurface() (+12 more)

### Community 29 - "Catálogo galáctico"
Cohesion: 0.21
Nodes (19): getExoplanets(), getGalaxyRenderer(), getInitial(), getStarCatalog(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog() (+11 more)

### Community 30 - "Disco e estrelas"
Cohesion: 0.11
Nodes (17): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskFragment, diskShell(), diskVertex (+9 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "Diagnóstico de desempenho"
Cohesion: 0.13
Nodes (14): assert, { chromium }, fs, measure(), os, { pathToFileURL }, run(), assert (+6 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.10
Nodes (20): airTarget, assert, behindLimb, commands, earth, effect, env, first (+12 more)

### Community 35 - "Responsabilidades e rótulos"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 36 - "Efeitos espaciais"
Cohesion: 0.13
Nodes (18): assert, ctx, first, fs, fullDyson, mirrorPanels(), moving, partialDyson (+10 more)

### Community 37 - "Interface terrestre"
Cohesion: 0.11
Nodes (9): assert, context, document, elements, frames, fs, sandbox, state (+1 more)

### Community 38 - "Lançamento estelar"
Cohesion: 0.21
Nodes (13): auPerDayToMetersPerSecond(), EARTH_MASS_IN_SOLAR_MASSES, launchable(), predictEncounter(), circle(), contactFraction, drawEncounter(), encounterSeconds (+5 more)

### Community 39 - "Consequências visuais"
Cohesion: 0.11
Nodes (18): after, assert, before, env, fs, fusion, gas, graze (+10 more)

### Community 40 - "Prévias pós-impacto"
Cohesion: 0.18
Nodes (14): decodeEarth(), assert, decode(), encode(), zlib, fs, output, panel() (+6 more)

### Community 41 - "Modelo estelar"
Cohesion: 0.24
Nodes (16): METERS_PER_AU, SOLAR_LUMINOSITY_W, activities, compactKinds, engulfedBodies(), irradiance(), predictExperiment(), predictStar() (+8 more)

### Community 42 - "Movimento galáctico"
Cohesion: 0.29
Nodes (14): rotationRate(), SOLAR_TURN_DAYS, TAU, armStrength(), generateStars(), modelPosition(), orbitConstants, orbitFrequencies() (+6 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "Catálogos e ejeções"
Cohesion: 0.12
Nodes (11): assert, env, fs, names, vm, assert, context, fs (+3 more)

### Community 47 - "Módulos e estado"
Cohesion: 0.12
Nodes (15): createLabState(), allowed, assert, bodies, circle, first, fs, lab (+7 more)

### Community 48 - "Equilíbrio da simulação"
Cohesion: 0.12
Nodes (16): assert, b, bad, E, earth(), env, fs, large (+8 more)

### Community 49 - "Comparação de impactos"
Cohesion: 0.12
Nodes (15): assert, earth, env, expectedScars, fs, initial, invalid, moon (+7 more)

### Community 50 - "Laboratório planetário"
Cohesion: 0.12
Nodes (15): act(), assert, bad, context, earth(), engine, fs, giants (+7 more)

### Community 51 - "Órbitas e vetores"
Cohesion: 0.38
Nodes (11): updateCatalog(), jumpOrbits(), cross(), dot(), mapVector(), advanceEllipse(), advanceHyperbola(), catalogOrbit() (+3 more)

### Community 52 - "Simulação de civilizações"
Cohesion: 0.13
Nodes (15): act(), assert, bad, before, body(), earth, engine, env (+7 more)

### Community 53 - "Consequências de colisões"
Cohesion: 0.12
Nodes (14): assert, b, badReport, before, collision, engine, entry, env (+6 more)

### Community 54 - "Cenários sem Sol"
Cohesion: 0.12
Nodes (15): assert, before, earth, env, fs, reference, removed, restored (+7 more)

### Community 55 - "Configuração TypeScript"
Cohesion: 0.12
Nodes (14): compilerOptions, allowJs, checkJs, lib, module, moduleResolution, noEmit, resolveJsonModule (+6 more)

### Community 56 - "Montagem para navegador"
Cohesion: 0.18
Nodes (9): buildOffline(), buildBrowserSources(), compile(), entries, fs, path, { rollup }, root (+1 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "Integração contínua"
Cohesion: 0.14
Nodes (13): runs-on, steps, jobs, check, name, on, permissions, contents (+5 more)

### Community 59 - "Mapas de superfície"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 61 - "Shaders planetários"
Cohesion: 0.16
Nodes (11): sharedShader, smallBody() [GLSL], nucleusDistance() [GLSL], smallBodiesShader, surfaceFinishShader, explorationFragment, fragment, impacts (+3 more)

### Community 62 - "Versão portátil"
Cohesion: 0.14
Nodes (13): assert, cinema, files, forbidden, fs, html, initial, launcher (+5 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (8): assert, checkAccretion(), fs, [mode, file], assert, env, fs, vm

### Community 66 - "Prévias planetárias"
Cohesion: 0.15
Nodes (9): path, entries, fs, images, path, entries, fs, path (+1 more)

### Community 67 - "Navegação da interface"
Cohesion: 0.35
Nodes (13): createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin(), selectBody() (+5 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.15
Nodes (12): assert, data, env, fs, invalid, jBody, jCopy, jSim (+4 more)

### Community 69 - "Estratégia galáctica"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "Texturas offline"
Cohesion: 0.23
Nodes (10): fs, path, asImage(), buildPlanetTextures(), fs, overviewMap(), path, portableTextures() (+2 more)

### Community 71 - "Gravidade estelar"
Cohesion: 0.39
Nodes (8): applyStellarExperiment(), launchAtStar(), integrate(), createSimulation(), advanceYearSteps(), accelerationsFor(), totalEnergy(), cloneJson()

### Community 72 - "Terreno e gigantes"
Cohesion: 0.18
Nodes (10): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+2 more)

### Community 73 - "Nuvens terrestres"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 74 - "Meteoros sucessivos"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 75 - "Publicação do simulador"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 76 - "Validação de cenários"
Cohesion: 0.53
Nodes (8): addBody(), isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), migrateClock(), parseEncounter(), parseScenario()

### Community 77 - "Interface de civilizações"
Cohesion: 0.42
Nodes (9): getInterstellar(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization(), updateOutpost() (+1 more)

### Community 78 - "Projeção da cena"
Cohesion: 0.22
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 79 - "Seleção de corpos"
Cohesion: 0.38
Nodes (8): createSceneController(), drawScene(), home(), zoom(), pickBody(), pickGalaxyObject(), stellarDistance(), zoomScene()

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "Testes da gênese"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "Relógio da interface"
Cohesion: 0.42
Nodes (7): createLocalSimulation(), createTimePlayback(), getTimeWorker(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), updateAdaptiveTime()

### Community 86 - "Interface de comparação"
Cohesion: 0.31
Nodes (7): createOrbitComparison(), createComparisonController(), receiveOrbitComparison(), startOrbitComparison(), stopOrbitComparison(), updateComparisonReadout(), updateImpactHistory()

### Community 87 - "Testes no navegador"
Cohesion: 0.29
Nodes (8): assert, checkEdition(), checkFirstImpact(), checkWorkers(), { chromium }, fs, { pathToFileURL }, run()

### Community 88 - "Conservação física"
Cohesion: 0.22
Nodes (7): assert, before, initialEnergy, merger, near(), orbit, simulate()

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "Cores e coordenadas"
Cohesion: 0.42
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 91 - "Início de impactos"
Cohesion: 0.25
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "Captura da gênese"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

### Community 93 - "Prévia de detritos"
Cohesion: 0.22
Nodes (7): earth, env, fs, moon, sim, svg, vm

### Community 94 - "Evolução prolongada"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 95 - "Superfície estelar"
Cohesion: 0.25
Nodes (7): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL], stellarSurfaceShader

### Community 96 - "Testes de comparação"
Cohesion: 0.25
Nodes (4): assert, env, fs, vm

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 99 - "Criação de corpos"
Cohesion: 0.48
Nodes (7): getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit(), updateReplacement()

### Community 100 - "Buraco negro"
Cohesion: 0.52
Nodes (4): drawBlackHole(), drawCanvasDisk(), randomSeed(), smooth()

### Community 101 - "Prévia de fratura"
Cohesion: 0.29
Nodes (6): entries, flowEntries, flowTiles, fs, path, tiles

### Community 102 - "Pluma de impacto"
Cohesion: 0.33
Nodes (5): impactVolume() [GLSL], plumeDensity() [GLSL], surfaceWorld() [GLSL], toView() [GLSL], impactPlumeShader

### Community 103 - "Fusão de superfícies"
Cohesion: 0.33
Nodes (5): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL], mergingSurfacesShader

### Community 104 - "Inicialização e estilos"
Cohesion: 0.40
Nodes (3): loadingDialog, runGameScripts(), startGame()

### Community 105 - "Superfície pós-impacto"
Cohesion: 0.40
Nodes (4): aftermathShader, stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 106 - "Composição visual"
Cohesion: 0.40
Nodes (4): compositeShader, giantRingDensity() [GLSL], grazingEmission() [GLSL], main() [GLSL]

### Community 107 - "Pluma de contato"
Cohesion: 0.40
Nodes (4): contactPlumeShader, contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 108 - "Verificação gráfica"
Cohesion: 0.40
Nodes (5): assert, bodyTexture(), capture(), captureStars(), checkStars()

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 110 - "Pós-impacto na GPU"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createImpactReportController()` connect `Relatórios do laboratório` to `Observatório e globo`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `Clima e expansão interestelar` be split into smaller, more focused modules?**
  _Cohesion score 0.0638680659670165 - nodes in this community are weakly interconnected._
- **Why does `getPlanetRenderer()` connect `Observatório e globo` to `Relatórios do laboratório`, `Câmera galáctica`, `Animação da gênese`, `Corpos e rótulos`, `Unidades e encontros`, `Movimento galáctico`, `Projeção da cena`, `Seleção de corpos`, `Relógio da interface`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `Tipos da simulação` be split into smaller, more focused modules?**
  _Cohesion score 0.05955734406438632 - nodes in this community are weakly interconnected._
- **Why does `degreesToRadians()` connect `Unidades e encontros` to `Clima e expansão interestelar`, `Relatórios do laboratório`, `Projeção de impactos`, `Perfis climáticos`, `Disco e estrelas`, `Lançamento estelar`, `Movimento galáctico`, `Controles planetários`, `Validação de cenários`, `Criação de corpos`, `Buraco negro`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `Renderização de planetas` be split into smaller, more focused modules?**
  _Cohesion score 0.05656565656565657 - nodes in this community are weakly interconnected._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.04081632653061224 - nodes in this community are weakly interconnected._