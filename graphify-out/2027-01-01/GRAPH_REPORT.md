# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 315 files · ~277,770 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3000 nodes · 7000 edges · 149 communities (134 shown, 15 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 198 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4b6811f8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Clima e expansão interestelar
- KM_PER_AU
- units.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- offline-html.cjs
- stellar-encounters.cjs
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- GalaxyRenderer
- createGenesis
- Corpos e rótulos
- Testes de detritos
- createBodiesController
- encounter.js
- isKilonovaContact
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- disk.js
- Testes de rotação
- Motor local
- ref_node_assert
- Cinema de impactos
- randomImpact
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- impact-playback.js
- ref_node_path
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- getPlanetRenderer
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- ref_node_vm
- Geração de superfícies
- Integração contínua
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- planets/globe.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- ease
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- domain/planets/climate.js
- validateNumber
- shader-giants.js
- ref_node_fs
- standalone.cjs
- Publicação do simulador
- simulation.d.ts
- Interface de civilizações
- app/kilonova.js
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- planets/planet-renderer.js
- Interface de comparação
- createProjectionController
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- createStellarPlayer
- assert
- Evolução prolongada
- reading
- mapVector
- Iluminação na GPU
- Comparação de trajetórias
- kilonova-orbit.js
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- surface-maps.cjs
- black-hole-cinema.js
- stellar-merger.js
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica
- genesis.cjs
- stellar-pair.js
- earth-clouds.cjs
- gpu-aftermath.cjs
- million-years.cjs
- stars/kilonova.js
- test-planet-evolution.py
- services.js
- degreesToRadians
- galaxy/coordinates.js
- repeated-meteors.cjs
- effects
- assert
- copy
- app/scene.js
- earth-canvas.js
- setupStellarLab
- kilonova-ejecta.js
- kilonova-light.js
- checkLaunch
- clamp
- comparison.cjs
- shader-small-bodies.js
- application/simulation.js
- preview-fracture.cjs
- calendar.js
- supernova-gas.js
- createDiagnostics
- aftermath.js
- shader-contact-plume.js

## God Nodes (most connected - your core abstractions)
1. `getPlanetRenderer()` - 49 edges
2. `ease01()` - 48 edges
3. `KM_PER_AU` - 47 edges
4. `PlanetRenderer` - 45 edges
5. `startApplication()` - 41 edges
6. `renderGlobe()` - 41 edges
7. `randomImpact()` - 40 edges
8. `degreesToRadians()` - 34 edges
9. `G` - 34 edges
10. `mapVector()` - 33 edges

## Surprising Connections (you probably didn't know these)
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `pairOf()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-binary.cjs → src/domain/stars/stellar-pair.js
- `checkTextureBlocks()` --calls--> `loadTextureDetail()`  [EXTRACTED]
  tests/standalone.cjs → src/infrastructure/browser/planet-textures.js
- `checkLaunch()` --calls--> `predictEncounter()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/domain/stars/encounter.js

## Import Cycles
- None detected.

## Communities (149 total, 15 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.21
Nodes (25): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+17 more)

### Community 1 - "KM_PER_AU"
Cohesion: 0.13
Nodes (28): GRAVITATIONAL_CONSTANT_SI, SOLAR_MASS_KG, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact() (+20 more)

### Community 2 - "units.js"
Cohesion: 0.12
Nodes (21): integrate(), accelerationsFor(), EARTH_MASS_IN_SOLAR_MASSES, EARTH_RADIUS_KM, G, KM_PER_AU, SOLAR_RADIUS_KM, allowed (+13 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (54): airBody, airEffect, airEvent, airSim, airView, assert, atlasContext, bodyTexture() (+46 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.08
Nodes (34): radiansToDegrees(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint() (+26 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "offline-html.cjs"
Cohesion: 0.29
Nodes (4): compressedScripts, fs, { gzipSync }, path

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.16
Nodes (36): getCollisions(), condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain(), debrisStructure() (+28 more)

### Community 11 - "Testes do renderizador"
Cohesion: 0.05
Nodes (33): assert, calls, canvas, constants, contextEvents, crop, crops, deformed (+25 more)

### Community 12 - "Teste visual de detritos"
Cohesion: 0.06
Nodes (28): accreting, assert, body, cold, contacts, context, crust, datedImpact (+20 more)

### Community 13 - "Configuração do projeto"
Cohesion: 0.07
Nodes (34): devDependencies, eslint@10.17.0, globals@17.15.1, knip@6.57.0, playwright-core@1.66.1, prettier@3.10.3, rollup@4.71.1, sharp@^0.35.6 (+26 more)

### Community 14 - "Testes interestelares"
Cohesion: 0.06
Nodes (29): assert, c, colony, combined, completed, copy, ctx, destination (+21 more)

### Community 15 - "GalaxyRenderer"
Cohesion: 0.13
Nodes (11): createCamera(), createProjection(), focus(), orbit(), overview(), pan(), releaseFocus(), updateCamera() (+3 more)

### Community 16 - "createGenesis"
Cohesion: 0.18
Nodes (20): contactClipSeconds, createGenesis(), cameraMode(), close(), fail(), openCinema(), rate(), render() (+12 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.04
Nodes (44): afterRepeat, assert, beforeLoad, changed, closePlanet, cold, companion, context (+36 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "createBodiesController"
Cohesion: 0.23
Nodes (15): projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+7 more)

### Community 20 - "encounter.js"
Cohesion: 0.19
Nodes (17): predictSupernova(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma(), setupLaunch(), aim() (+9 more)

### Community 21 - "isKilonovaContact"
Cohesion: 0.52
Nodes (6): isKilonovaContact(), createSimulationController(), acceptState(), api(), poll(), setConnection()

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (4): debrisDustSprite(), drawDebrisStreams(), loadEarthPixels(), PlanetRenderer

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
Cohesion: 0.06
Nodes (29): assert, beforeShot, collision, created, earth(), env, expanded, extra (+21 more)

### Community 28 - "kilonova.cjs"
Cohesion: 0.05
Nodes (43): arrivals, assert, before, binary, changed, circular, coarse, contact (+35 more)

### Community 29 - "Catálogo galáctico"
Cohesion: 0.23
Nodes (18): getGalaxyRenderer(), getInitial(), getStarCatalog(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog(), createGalaxyController() (+10 more)

### Community 30 - "disk.js"
Cohesion: 0.22
Nodes (8): main() [GLSL], peak() [GLSL], density() [GLSL], noise() [GLSL], smoothNoise() [GLSL], clouds() [GLSL], nurseries() [GLSL], main() [GLSL]

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "ref_node_assert"
Cohesion: 0.07
Nodes (25): assert, { chromium }, fs, measure(), os, { pathToFileURL }, run(), assert (+17 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.10
Nodes (20): airTarget, assert, behindLimb, commands, earth, effect, env, first (+12 more)

### Community 35 - "randomImpact"
Cohesion: 0.19
Nodes (16): contactView(), drawContactSpray(), spheroidDepth(), drawLunarContact(), drawLunarMineral(), drawMagmaRain(), lunarCrust(), noise() (+8 more)

### Community 36 - "Efeitos espaciais"
Cohesion: 0.13
Nodes (18): assert, ctx, first, fs, fullDyson, mirrorPanels(), moving, partialDyson (+10 more)

### Community 37 - "Interface terrestre"
Cohesion: 0.11
Nodes (9): assert, context, document, elements, frames, fs, sandbox, state (+1 more)

### Community 38 - "Lançamento estelar"
Cohesion: 0.04
Nodes (49): abandoned, afterMoon, afterReload, between, blast, byDistance, center, context (+41 more)

### Community 39 - "Consequências visuais"
Cohesion: 0.11
Nodes (18): after, assert, before, env, fs, fusion, gas, graze (+10 more)

### Community 40 - "planet-textures.cjs"
Cohesion: 0.14
Nodes (20): decodeEarth(), asImage(), buildPlanetTextures(), fs, overviewMap(), path, staticDir, assert (+12 more)

### Community 41 - "impact-playback.js"
Cohesion: 0.21
Nodes (23): getLabProfiles(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity(), ejectaLanding(), ejectaPosition(), ejectaSlabs() (+15 more)

### Community 42 - "ref_node_path"
Cohesion: 0.08
Nodes (17): path, fs, html, { maps }, path, preload, scripts, source (+9 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "getPlanetRenderer"
Cohesion: 0.12
Nodes (25): copy(), normal, simulateEncounter(), tangent, createGlobeControls(), getPlanetRenderer(), createObservatoryController(), drawCometEnvelope() (+17 more)

### Community 47 - "Módulos e estado"
Cohesion: 0.12
Nodes (14): arguments(), bounded(), callers(), candidates(), cross_check(), display(), excerpt(), main() (+6 more)

### Community 48 - "Equilíbrio da simulação"
Cohesion: 0.12
Nodes (16): assert, b, bad, E, earth(), env, fs, large (+8 more)

### Community 49 - "Comparação de impactos"
Cohesion: 0.12
Nodes (15): assert, earth, env, expectedScars, fs, initial, invalid, moon (+7 more)

### Community 50 - "Laboratório planetário"
Cohesion: 0.12
Nodes (15): act(), assert, bad, context, earth(), engine, fs, giants (+7 more)

### Community 51 - "stellar-multiple.cjs"
Cohesion: 0.05
Nodes (49): closestBinary(), acceleration(), advanced, angularMomentum(), assert, binary, bodyNamed(), changedPair (+41 more)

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

### Community 56 - "ref_node_vm"
Cohesion: 0.12
Nodes (14): buildOffline(), assert, env, fs, names, vm, buildBrowserSources(), compile() (+6 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "Integração contínua"
Cohesion: 0.14
Nodes (13): runs-on, steps, jobs, check, name, on, permissions, contents (+5 more)

### Community 59 - "responsibilities.cjs"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 62 - "planets/globe.js"
Cohesion: 0.09
Nodes (44): loadTextureDetail(), getLab(), getPlanetAssets(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), contactBounds() (+36 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "ease"
Cohesion: 0.28
Nodes (14): breakupDays(), drawPlasma(), drawStellarFrame(), drawStellarOptics(), createSupernovaFrame(), drawCollapse(), drawOrbits(), drawLayer() (+6 more)

### Community 67 - "Navegação da interface"
Cohesion: 0.35
Nodes (13): createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin(), selectBody() (+5 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.15
Nodes (12): assert, data, env, fs, invalid, jBody, jCopy, jSim (+4 more)

### Community 69 - "Estratégia galáctica"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "domain/planets/climate.js"
Cohesion: 0.18
Nodes (36): absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), ensure(), flux(), formImpactMoon(), giant() (+28 more)

### Community 71 - "validateNumber"
Cohesion: 0.22
Nodes (21): addBody(), isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), agingTrackPoint(), predictAging(), stellarProgress() (+13 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "ref_node_fs"
Cohesion: 0.08
Nodes (17): assert, context, fs, vm, assert, checkAccretion(), fs, [mode, file] (+9 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.11
Nodes (28): asciiPairs, decodePortableImage(), digit(), extraPairs, assert, checkPortable(), checkTextureBlocks(), files (+20 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.07
Nodes (41): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+33 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.42
Nodes (9): getInterstellar(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization(), updateOutpost() (+1 more)

### Community 78 - "app/kilonova.js"
Cohesion: 0.22
Nodes (21): neutronMassLimit, neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), createKilonovaPainter(), frameSize(), kilonovaContact (+13 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.06
Nodes (33): irradiance(), assert, center, collision, context, copy(), created, ellipse (+25 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "browser.cjs"
Cohesion: 0.08
Nodes (44): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult() (+36 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "planets/planet-renderer.js"
Cohesion: 0.17
Nodes (21): blendView(), pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector() (+13 more)

### Community 87 - "createProjectionController"
Cohesion: 0.24
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 88 - "shader-merging-surfaces.js"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "galaxy/galaxy-renderer.js"
Cohesion: 0.29
Nodes (12): rotationRate(), armStrength(), generateStars(), modelPosition(), orbitConstants, orbitFrequencies(), SPIRAL_MODEL, spiralPhase() (+4 more)

### Community 91 - "Início de impactos"
Cohesion: 0.20
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "createStellarPlayer"
Cohesion: 0.39
Nodes (5): createStellarPlayer(), close(), play(), returnToLab(), showActions()

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.17
Nodes (30): SECONDS_PER_DAY, breaksMoon(), disperseRings(), formBelt(), hasRings(), startExposure(), startStellarEffects(), stellarReading() (+22 more)

### Community 95 - "reading"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "mapVector"
Cohesion: 0.22
Nodes (22): updateCatalog(), launchCollision(), releaseMoons(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody() (+14 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.16
Nodes (25): inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar, launch() (+17 more)

### Community 99 - "kilonova-orbit.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 100 - "star-layer.js"
Cohesion: 0.14
Nodes (10): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskShell(), GalacticStarLayer (+2 more)

### Community 101 - "app/stellar-energy.js"
Cohesion: 0.15
Nodes (20): events, item(), labels, population, setupStellarEffects(), showFronts(), showHistory(), showWorld() (+12 more)

### Community 102 - "shader-impact-plume.js"
Cohesion: 0.40
Nodes (4): impactVolume() [GLSL], plumeDensity() [GLSL], surfaceWorld() [GLSL], toView() [GLSL]

### Community 103 - "shader-composite.js"
Cohesion: 0.33
Nodes (5): composeImpact() [GLSL], addGrazingEmission() [GLSL], grazingEmission() [GLSL], giantRingDensity() [GLSL], composeSurface() [GLSL]

### Community 104 - "Inicialização e estilos"
Cohesion: 0.43
Nodes (5): loadingDialog, loadPlanetTextures(), runGameScripts(), startGame(), unpackScript()

### Community 105 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 106 - "black-hole-cinema.js"
Cohesion: 0.12
Nodes (30): accretionAt(), combinedSupply(), collapseSeconds, drawBlackHoleEncounter(), drawCollapse(), drawFallback(), drawHole(), drawLimit() (+22 more)

### Community 107 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 108 - "Verificação gráfica"
Cohesion: 0.22
Nodes (18): STEFAN_BOLTZMANN_SI, gameValidate(), projectileComposition(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS, maxStellarEvents, frontsOf() (+10 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.16
Nodes (12): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, assert, ejecta, flux (+4 more)

### Community 118 - "genesis.cjs"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 119 - "stellar-pair.js"
Cohesion: 0.14
Nodes (35): luminositySolar(), stellarValues(), availableCompanionName(), binaryMembers(), companionNumber(), describePair(), describeSystem(), headOnApproach() (+27 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "stars/kilonova.js"
Cohesion: 0.42
Nodes (8): LIGHT_KM_PER_SECOND, kilonovaBalance(), referenceEjecta, neutronContact(), neutronKind(), neutronRemnant(), predictKilonova(), remnantBalance()

### Community 125 - "services.js"
Cohesion: 0.13
Nodes (23): application, createGalaxyRenderer(), createGenesis(), createLab(), createLocalSimulation(), createOrbitComparison(), createPlanetRenderer(), createTimePlayback() (+15 more)

### Community 126 - "degreesToRadians"
Cohesion: 0.17
Nodes (23): auPerDayToKmPerSecond(), auPerDayToMetersPerSecond(), degreesToRadians(), kmPerSecondToAuPerDay(), accretingRemnant(), advanceAccretion(), massTransfer(), schwarzschildKm() (+15 more)

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.42
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "app/scene.js"
Cohesion: 0.29
Nodes (14): orbitalReference(), ringExtent(), markBarycenter(), systemSpan(), createSceneController(), drawFocusedWorld(), drawScene(), focusedWorld() (+6 more)

### Community 133 - "earth-canvas.js"
Cohesion: 0.53
Nodes (6): drawEarthCanvas(), drawStellarSurface(), mix(), stellarColor(), stellarMaterial(), surfaceFrame()

### Community 134 - "setupStellarLab"
Cohesion: 0.39
Nodes (12): setupStellarLab(), advance(), inputs(), previewAge(), refresh(), reportExperiment(), row(), run() (+4 more)

### Community 135 - "kilonova-ejecta.js"
Cohesion: 0.29
Nodes (10): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), createKilonovaEjecta(), deposit(), drawFilaments() (+2 more)

### Community 136 - "kilonova-light.js"
Cohesion: 0.46
Nodes (7): METERS_PER_AU, area(), componentEnergy(), kilonovaFluence(), kilonovaFlux(), kilonovaPower(), kilonovaScale()

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "clamp"
Cohesion: 0.54
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

### Community 139 - "comparison.cjs"
Cohesion: 0.25
Nodes (4): assert, env, fs, vm

### Community 141 - "application/simulation.js"
Cohesion: 0.17
Nodes (20): encounterBlackHole(), launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), finishPassage() (+12 more)

### Community 142 - "preview-fracture.cjs"
Cohesion: 0.29
Nodes (6): entries, flowEntries, flowTiles, fs, path, tiles

### Community 144 - "calendar.js"
Cohesion: 0.40
Nodes (4): MILLISECONDS_PER_DAY, SIMULATION_EPOCH_MS, simulationClockFormatter, simulationDateFormatter

### Community 145 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 146 - "createDiagnostics"
Cohesion: 0.50
Nodes (3): createDiagnostics(), mean(), refresh()

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

## Knowledge Gaps
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `units.js` to `Clima e expansão interestelar`, `KM_PER_AU`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `encounter.js`, `kilonova.cjs`, `randomImpact`, `Lançamento estelar`, `impact-playback.js`, `getPlanetRenderer`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `planets/planet-renderer.js`, `Interface de comparação`, `Evolução prolongada`, `mapVector`, `black-hole-cinema.js`, `stellar-merger.js`, `stellar-pair.js`, `services.js`, `degreesToRadians`, `app/scene.js`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `KM_PER_AU` be split into smaller, more focused modules?**
  _Cohesion score 0.13076923076923078 - nodes in this community are weakly interconnected._
- **Why does `G` connect `units.js` to `KM_PER_AU`, `stellar-encounters.cjs`, `Projeção de impactos`, `Corpos e rótulos`, `kilonova.cjs`, `randomImpact`, `Lançamento estelar`, `stellar-multiple.cjs`, `responsibilities.cjs`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `Evolução prolongada`, `mapVector`, `Recursos da GPU`, `stellar-pair.js`, `services.js`, `degreesToRadians`, `application/simulation.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `units.js` be split into smaller, more focused modules?**
  _Cohesion score 0.11576354679802955 - nodes in this community are weakly interconnected._
- **Why does `getPlanetRenderer()` connect `getPlanetRenderer` to `laboratory/lab-ui.js`, `GalaxyRenderer`, `createGenesis`, `createBodiesController`, `createProjectionController`, `galaxy/galaxy-renderer.js`, `app/stellar-energy.js`, `black-hole-cinema.js`, `services.js`, `app/scene.js`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.03896103896103896 - nodes in this community are weakly interconnected._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07678075855689177 - nodes in this community are weakly interconnected._