# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 321 files · ~282,309 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3086 nodes · 7220 edges · 148 communities (133 shown, 15 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 205 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3fdb18db`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/app.js
- planets/globe.js
- app/kilonova.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- stellar-launch.js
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
- getPlanetRenderer
- stellar-merger.js
- globe-controls.cjs
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- planets/globe.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- preview-genesis.cjs
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- ref_node_vm
- ref_node_path
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- services.js
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- collisions/collisions.js
- Geração de superfícies
- deploy
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- randomImpact
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- supernova-frame.js
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- planets/lab.js
- application/simulation.js
- shader-giants.js
- stellar-lab.js
- standalone.cjs
- Publicação do simulador
- simulation.d.ts
- Interface de civilizações
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- portable-maps.cjs
- modules.cjs
- kilonova-ejecta.js
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- units.js
- assert
- Evolução prolongada
- reading
- modules.cjs
- Iluminação na GPU
- Comparação de trajetórias
- numeric-controls.cjs
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- stars/accretion.js
- domain/planets/climate.js
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- units.cjs
- Validação gráfica
- earth-clouds.cjs
- gpu-aftermath.cjs
- million-years.cjs
- numeric-controls.js
- test-planet-evolution.py
- surface-maps.cjs
- repeated-meteors.cjs
- galaxy/coordinates.js
- createProjectionController
- effects
- assert
- copy
- planets/planet-renderer.js
- createImpactReportController
- application/simulation.js
- createCompactBodyPainter
- application/comparison.js
- checkLaunch
- earth-canvas.js
- shader-small-bodies.js
- disk.js
- kilonova-orbit.js
- auPerDayToKmPerSecond
- ref_node_fs
- preview-debris.cjs
- aftermath.js
- shader-contact-plume.js
- checkStellarEncounters
- clamp
- stellar-pair.js
- preview-fracture.cjs

## God Nodes (most connected - your core abstractions)
1. `ease01()` - 49 edges
2. `KM_PER_AU` - 48 edges
3. `PlanetRenderer` - 46 edges
4. `getPlanetRenderer()` - 46 edges
5. `startApplication()` - 42 edges
6. `renderGlobe()` - 41 edges
7. `setupStellarBinary()` - 40 edges
8. `randomImpact()` - 40 edges
9. `setupStellarLab()` - 36 edges
10. `mapVector()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `pairOf()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-binary.cjs → src/domain/stars/stellar-pair.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `inventory()` --calls--> `accretionAt()`  [EXTRACTED]
  tests/black-hole.cjs → src/domain/stars/accretion.js
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js

## Import Cycles
- None detected.

## Communities (148 total, 15 thin omitted)

### Community 0 - "app/app.js"
Cohesion: 0.11
Nodes (30): isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createLocalSimulation(), createOrbitComparison(), createPlanetRenderer() (+22 more)

### Community 1 - "planets/globe.js"
Cohesion: 0.19
Nodes (22): getCollisions(), getLab(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), contactBounds(), globeExtent() (+14 more)

### Community 2 - "app/kilonova.js"
Cohesion: 0.24
Nodes (22): kilonovaPower(), kilonovaScale(), neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), createKilonovaPainter(), frameSize() (+14 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (54): airBody, airEffect, airEvent, airSim, airView, assert, atlasContext, bodyTexture() (+46 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.09
Nodes (24): createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint(), spherePreview() (+16 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.09
Nodes (21): assert, b, crater, damage(), earth(), effect, end, engine (+13 more)

### Community 8 - "stellar-launch.js"
Cohesion: 0.18
Nodes (17): availableCompanionName(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma(), setupLaunch(), aim() (+9 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.16
Nodes (35): condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain(), debrisStructure(), giantShard() (+27 more)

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
Nodes (22): contactClipSeconds, maxContactStepSeconds, createGenesis(), cameraMode(), close(), fail(), openCinema(), rate() (+14 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.04
Nodes (44): afterRepeat, assert, beforeLoad, changed, closePlanet, cold, companion, context (+36 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "getPlanetRenderer"
Cohesion: 0.23
Nodes (15): projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+7 more)

### Community 20 - "stellar-merger.js"
Cohesion: 0.52
Nodes (6): contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 21 - "globe-controls.cjs"
Cohesion: 0.11
Nodes (16): assert, env, first, free, fs, initial, larger, marker (+8 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (7): debrisDustSprite(), drawDebrisStreams(), lunarCrust(), noise(), PlanetRenderer, projectileImage(), initializeGL()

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

### Community 30 - "planets/globe.js"
Cohesion: 0.11
Nodes (25): loadTextureDetail(), getPlanetAssets(), loadEarthPixels(), beginImpactSurface(), bindImpactSurface(), createImpactTarget(), profiles, surfaceAliases (+17 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "benchmark.cjs"
Cohesion: 0.13
Nodes (14): assert, { chromium }, fs, measure(), os, { pathToFileURL }, run(), assert (+6 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.07
Nodes (31): airTarget, assert, behindLimb, commands, contact, earth, effect, entryEvent (+23 more)

### Community 35 - "preview-genesis.cjs"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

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
Nodes (21): decodeEarth(), asImage(), buildPlanetTextures(), fs, overviewMap(), path, staticDir, textureFiles() (+13 more)

### Community 41 - "ref_node_vm"
Cohesion: 0.19
Nodes (9): path, buildBrowserSources(), compile(), entries, fs, path, { rollup }, root (+1 more)

### Community 42 - "ref_node_path"
Cohesion: 0.07
Nodes (18): fs, html, { maps }, path, preload, scripts, source, textures (+10 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "services.js"
Cohesion: 0.14
Nodes (23): createGlobeControls(), getPlanetRenderer(), ringExtent(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite(), openObservatory() (+15 more)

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
Nodes (48): acceleration(), advanced, angularMomentum(), assert, binary, bodyNamed(), changedPair, checkForces() (+40 more)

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

### Community 56 - "collisions/collisions.js"
Cohesion: 0.15
Nodes (24): G, SOLAR_MASS_KG, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact() (+16 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "deploy"
Cohesion: 0.07
Nodes (31): runs-on, steps, concurrency, environment, if, needs, permissions, runs-on (+23 more)

### Community 59 - "responsibilities.cjs"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 62 - "randomImpact"
Cohesion: 0.18
Nodes (30): entryAtmosphere(), getLabProfiles(), contactView(), drawContactSpray(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain() (+22 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "supernova-frame.js"
Cohesion: 0.18
Nodes (16): createSupernovaFrame(), drawCollapse(), drawOrbits(), drawLayer(), flashSeconds, novaSeconds, createGasLayers(), prepare() (+8 more)

### Community 67 - "Navegação da interface"
Cohesion: 0.32
Nodes (14): getExoplanets(), createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin() (+6 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.11
Nodes (16): assert, data, env, fs, invalid, jBody, jCopy, jSim (+8 more)

### Community 69 - "Estratégia galáctica"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "planets/lab.js"
Cohesion: 0.21
Nodes (25): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+17 more)

### Community 71 - "application/simulation.js"
Cohesion: 0.20
Nodes (23): addBody(), isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), stellarProgress(), kilonovaBalance(), neutronContact() (+15 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "stellar-lab.js"
Cohesion: 0.06
Nodes (75): interpolate(), stellarAdjustments(), adjust(), clamp(), agingTrackPoint(), predictAging(), photosphereLuminosity(), predictExperiment() (+67 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.15
Nodes (15): assert, checkPortable(), checkTextureBlocks(), files, forbidden, fs, initial, launcher (+7 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.07
Nodes (41): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+33 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.42
Nodes (9): getInterstellar(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization(), updateOutpost() (+1 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.05
Nodes (38): aimed, assert, blackHole, center, collision, compactSystem, context, copy() (+30 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "browser.cjs"
Cohesion: 0.09
Nodes (40): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult() (+32 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "portable-maps.cjs"
Cohesion: 0.16
Nodes (16): asciiPairs, decodePortableImage(), digit(), extraPairs, asciiDigit(), encodePortableImage(), compressedScripts, fs (+8 more)

### Community 86 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

### Community 87 - "kilonova-ejecta.js"
Cohesion: 0.29
Nodes (10): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), createKilonovaEjecta(), deposit(), drawFilaments() (+2 more)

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

### Community 92 - "units.js"
Cohesion: 0.16
Nodes (21): copy(), normal, simulateEncounter(), tangent, auPerDayToKmPerSecond(), auPerDayToMetersPerSecond(), degreesToRadians(), KM_PER_AU (+13 more)

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.13
Nodes (43): SECONDS_PER_DAY, ensure(), formImpactMoon(), giant(), record(), supported(), advance(), breaksMoon() (+35 more)

### Community 95 - "reading"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "modules.cjs"
Cohesion: 0.22
Nodes (22): updateCatalog(), launchCollision(), releaseMoons(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody() (+14 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.16
Nodes (25): inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar, launch() (+17 more)

### Community 99 - "numeric-controls.cjs"
Cohesion: 0.13
Nodes (11): key(), append(), assert, earth, events, fields, form, fs (+3 more)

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

### Community 106 - "stars/accretion.js"
Cohesion: 0.21
Nodes (19): integrate(), accelerationsFor(), captureInOrbit(), accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), drainDays (+11 more)

### Community 107 - "domain/planets/climate.js"
Cohesion: 0.18
Nodes (31): GRAVITATIONAL_CONSTANT_SI, STEFAN_BOLTZMANN_SI, absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), flux(), meltFraction() (+23 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.22
Nodes (18): DAYS_PER_JULIAN_YEAR, gameValidate(), projectileComposition(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS, maxStellarEvents, frontsOf() (+10 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "units.cjs"
Cohesion: 0.17
Nodes (11): arc(), channels(), createTimePlayback(), mix(), assert, ejecta, flux, near() (+3 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.15
Nodes (11): MILLISECONDS_PER_DAY, formatSimulationDate(), SIMULATION_EPOCH_MS, simulationClockFormatter, simulationDateFormatter, assert, ctx, fs (+3 more)

### Community 123 - "numeric-controls.js"
Cohesion: 0.30
Nodes (10): adjustBodySize(), adjustComposition(), beginAdjustment(), binaryCurves, installNumericControls(), sync(), limits, linkedGroup() (+2 more)

### Community 125 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 126 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.42
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "createProjectionController"
Cohesion: 0.22
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "planets/planet-renderer.js"
Cohesion: 0.17
Nodes (23): blendView(), pickSurface(), rotateView(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+15 more)

### Community 133 - "createImpactReportController"
Cohesion: 0.32
Nodes (10): radiansToDegrees(), createImpactReportController(), changeTable(), focusImpact(), impactInventory(), phaseOf(), recentSites(), selectedSite() (+2 more)

### Community 134 - "application/simulation.js"
Cohesion: 0.17
Nodes (21): encounterBlackHole(), launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), finishPassage() (+13 more)

### Community 135 - "createCompactBodyPainter"
Cohesion: 0.17
Nodes (15): breakupDays(), collapseSeconds, drawCollapse(), drawMatter(), swirl(), drawBlackHoleLight(), drawDisk(), lensedSky() (+7 more)

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "earth-canvas.js"
Cohesion: 0.27
Nodes (12): spinVector(), worldToSurface(), drawEarthCanvas(), drawStellarBelt(), fragments(), minerals, nativeRings(), drawStellarSurface() (+4 more)

### Community 141 - "disk.js"
Cohesion: 0.22
Nodes (8): main() [GLSL], peak() [GLSL], density() [GLSL], noise() [GLSL], smoothNoise() [GLSL], clouds() [GLSL], nurseries() [GLSL], main() [GLSL]

### Community 142 - "kilonova-orbit.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 144 - "auPerDayToKmPerSecond"
Cohesion: 0.27
Nodes (9): EARTH_MASS_IN_SOLAR_MASSES, EARTH_RADIUS_KM, getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit() (+1 more)

### Community 145 - "ref_node_fs"
Cohesion: 0.05
Nodes (26): buildOffline(), assert, env, fs, names, vm, assert, env (+18 more)

### Community 146 - "preview-debris.cjs"
Cohesion: 0.22
Nodes (7): earth, env, fs, moon, sim, svg, vm

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 149 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 153 - "clamp"
Cohesion: 0.54
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

### Community 155 - "stellar-pair.js"
Cohesion: 0.25
Nodes (16): luminositySolar(), binaryMembers(), checkMergerLimits(), companionNumber(), describePair(), describeSystem(), headOnApproach(), innerPerturbation() (+8 more)

### Community 156 - "preview-fracture.cjs"
Cohesion: 0.29
Nodes (6): entries, flowEntries, flowTiles, fs, path, tiles

## Knowledge Gaps
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `units.js` to `app/app.js`, `planets/globe.js`, `laboratory/lab-ui.js`, `stellar-launch.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `getPlanetRenderer`, `stellar-merger.js`, `kilonova.cjs`, `Lançamento estelar`, `collisions/collisions.js`, `randomImpact`, `planets/lab.js`, `application/simulation.js`, `stellar-lab.js`, `Publicação do simulador`, `stellar-binary.cjs`, `Evolução prolongada`, `modules.cjs`, `stars/accretion.js`, `numeric-controls.js`, `planets/planet-renderer.js`, `application/comparison.js`, `earth-canvas.js`, `stellar-pair.js`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `app/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10569105691056911 - nodes in this community are weakly interconnected._
- **Why does `rollup` connect `Configuração do projeto` to `ref_node_vm`, `modules.cjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.03896103896103896 - nodes in this community are weakly interconnected._
- **Why does `G` connect `collisions/collisions.js` to `app/app.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Corpos e rótulos`, `kilonova.cjs`, `Lançamento estelar`, `stellar-multiple.cjs`, `responsibilities.cjs`, `application/simulation.js`, `stellar-lab.js`, `Publicação do simulador`, `stellar-binary.cjs`, `modules.cjs`, `units.js`, `modules.cjs`, `stars/accretion.js`, `units.cjs`, `application/simulation.js`, `earth-canvas.js`, `auPerDayToKmPerSecond`, `stellar-pair.js`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09309309309309309 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._