# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 312 files · ~276,652 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2951 nodes · 6917 edges · 150 communities (134 shown, 16 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 196 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `41ba828b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Clima e expansão interestelar
- KM_PER_AU
- planets/globe.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- earth-canvas.js
- stellar-encounters.cjs
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- Câmera galáctica
- createGenesis
- Corpos e rótulos
- Testes de detritos
- domain/planets/climate.js
- stellar-launch.js
- app/app.js
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- Disco e estrelas
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- Responsabilidades e rótulos
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- surface-maps.cjs
- Modelo estelar
- galaxy/galaxy-renderer.js
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- ui/impact-comparison.js
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- ref_node_fs
- Geração de superfícies
- Integração contínua
- application/simulation.js
- Controles planetários
- Shaders planetários
- stellar-belt.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- ease
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- domain/planets/climate.js
- validateNumber
- Terreno e gigantes
- Nuvens terrestres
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
- impact-playback.js
- Interface de comparação
- Testes no navegador
- Conservação física
- Sucessão ecológica
- createImpactReportController
- Início de impactos
- Captura da gênese
- Prévia de detritos
- Evolução prolongada
- Superfície estelar
- application/simulation.js
- Iluminação na GPU
- Comparação de trajetórias
- kilonova-frame.js
- clamp
- app/stellar-energy.js
- Pluma de impacto
- Fusão de superfícies
- Inicialização e estilos
- getPlanetRenderer
- black-hole-cinema.js
- stellar-merger.js
- Verificação gráfica
- Configuração Prettier
- Pós-impacto na GPU
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica
- genesis.cjs
- stellarSystem
- ref_node_vm
- gpu-aftermath.cjs
- million-years.cjs
- galaxy/coordinates.js
- test-planet-evolution.py
- createClockController
- stars/accretion.js
- build-pages.cjs
- effects
- assert
- copy
- app/scene.js
- units.js
- stellar-lab.js
- kilonova-ejecta.js
- createSessionController
- checkLaunch
- createCompactBodyPainter
- createProjectionController
- shader-small-bodies.js
- conservation.cjs
- preview-genesis.cjs
- createStellarPlayer
- createExperimentsController
- supernova-gas.js
- calendar.js
- createHabitabilityController
- capture
- loadSurface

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
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `checkLaunch()` --calls--> `auPerDayToKmPerSecond()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/core/physics/units.js
- `checkLaunch()` --calls--> `predictEncounter()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/domain/stars/encounter.js

## Import Cycles
- None detected.

## Communities (150 total, 16 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.34
Nodes (14): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+6 more)

### Community 1 - "KM_PER_AU"
Cohesion: 0.14
Nodes (26): G, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact(), downrange() (+18 more)

### Community 2 - "planets/globe.js"
Cohesion: 0.09
Nodes (48): loadTextureDetail(), getLab(), getPlanetAssets(), blendView(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood() (+40 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (47): airBody, airEffect, airEvent, airSim, airView, atlasContext, canvas, closeView (+39 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.14
Nodes (13): createGlobeControls(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createGlobeController(), homeView(), mirrorPreview() (+5 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "earth-canvas.js"
Cohesion: 0.53
Nodes (6): drawEarthCanvas(), drawStellarSurface(), mix(), stellarColor(), stellarMaterial(), surfaceFrame()

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.15
Nodes (40): getCollisions(), condensationAngles, condensationOffset(), condensationShares, DEBRIS_GRAINS, debrisAccretion(), debrisFlight(), debrisGrain() (+32 more)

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

### Community 19 - "domain/planets/climate.js"
Cohesion: 0.32
Nodes (13): absorbedFlux(), analyseGiant(), ensure(), flux(), formImpactMoon(), giant(), record(), relaxTemperature() (+5 more)

### Community 20 - "stellar-launch.js"
Cohesion: 0.18
Nodes (18): EARTH_MASS_IN_SOLAR_MASSES, predictSupernova(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma(), setupLaunch() (+10 more)

### Community 21 - "app/app.js"
Cohesion: 0.12
Nodes (24): isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createOrbitComparison(), createPlanetRenderer(), startApplication() (+16 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (5): drawDebrisStreams(), lunarCrust(), noise(), PlanetRenderer, initializeGL()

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
Cohesion: 0.22
Nodes (18): getExoplanets(), getGalaxyRenderer(), getInitial(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog(), createGalaxyController() (+10 more)

### Community 30 - "Disco e estrelas"
Cohesion: 0.09
Nodes (18): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskShell(), main() [GLSL] (+10 more)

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
Cohesion: 0.04
Nodes (49): abandoned, afterMoon, afterReload, between, blast, byDistance, center, context (+41 more)

### Community 39 - "Consequências visuais"
Cohesion: 0.11
Nodes (18): after, assert, before, env, fs, fusion, gas, graze (+10 more)

### Community 40 - "surface-maps.cjs"
Cohesion: 0.08
Nodes (33): decodeEarth(), assert, crypto, env, fs, manifest, renderer, rgb (+25 more)

### Community 41 - "Modelo estelar"
Cohesion: 0.25
Nodes (23): getLabProfiles(), contactView(), drawContactSpray(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity() (+15 more)

### Community 42 - "galaxy/galaxy-renderer.js"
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

### Community 46 - "ui/impact-comparison.js"
Cohesion: 0.39
Nodes (7): approachFrame(), response(), create(), paint(), render(), select(), encounter()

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

### Community 56 - "ref_node_fs"
Cohesion: 0.06
Nodes (28): buildOffline(), path, buildBrowserSources(), compile(), entries, fs, path, { rollup } (+20 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "Integração contínua"
Cohesion: 0.14
Nodes (13): runs-on, steps, jobs, check, name, on, permissions, contents (+5 more)

### Community 59 - "application/simulation.js"
Cohesion: 0.12
Nodes (30): encounterBlackHole(), launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), finishPassage() (+22 more)

### Community 62 - "stellar-belt.js"
Cohesion: 0.60
Nodes (4): drawStellarBelt(), fragments(), minerals, nativeRings()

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
Cohesion: 0.47
Nodes (9): createSupernovaFrame(), drawCollapse(), drawOrbits(), drawLayer(), createEjecta(), drawBurst(), drawRays(), radiance() (+1 more)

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
Cohesion: 0.15
Nodes (35): analyse(), co2Inventory(), meltFraction(), rockEnthalpy(), rockTemperature(), settleCO2(), supported(), vaporDays() (+27 more)

### Community 71 - "validateNumber"
Cohesion: 0.19
Nodes (23): addBody(), LIGHT_KM_PER_SECOND, isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), stellarProgress(), kilonovaBalance() (+15 more)

### Community 72 - "Terreno e gigantes"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "Nuvens terrestres"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.14
Nodes (13): assert, cinema, files, forbidden, fs, html, initial, launcher (+5 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.07
Nodes (41): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+33 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.39
Nodes (10): getInterstellar(), getStarCatalog(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization() (+2 more)

### Community 78 - "app/kilonova.js"
Cohesion: 0.24
Nodes (22): kilonovaPower(), kilonovaScale(), neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), createKilonovaPainter(), frameSize() (+14 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.06
Nodes (33): stellarPair(), assert, center, collision, context, copy(), created, ellipse (+25 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "browser.cjs"
Cohesion: 0.08
Nodes (43): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult() (+35 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "impact-playback.js"
Cohesion: 0.18
Nodes (28): pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+20 more)

### Community 87 - "Testes no navegador"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 88 - "Conservação física"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "createImpactReportController"
Cohesion: 0.32
Nodes (10): radiansToDegrees(), createImpactReportController(), changeTable(), focusImpact(), impactInventory(), phaseOf(), recentSites(), selectedSite() (+2 more)

### Community 91 - "Início de impactos"
Cohesion: 0.20
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "Captura da gênese"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 93 - "Prévia de detritos"
Cohesion: 0.19
Nodes (16): EARTH_RADIUS_KM, projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels() (+8 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.14
Nodes (36): METERS_PER_AU, SECONDS_PER_DAY, breaksMoon(), disperseRings(), hasRings(), startExposure(), startStellarEffects(), stellarReading() (+28 more)

### Community 95 - "Superfície estelar"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "application/simulation.js"
Cohesion: 0.21
Nodes (23): updateCatalog(), launchCollision(), releaseMoons(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody() (+15 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.16
Nodes (25): inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar, launch() (+17 more)

### Community 99 - "kilonova-frame.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 100 - "clamp"
Cohesion: 0.54
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

### Community 101 - "app/stellar-energy.js"
Cohesion: 0.15
Nodes (20): events, item(), labels, population, setupStellarEffects(), showFronts(), showHistory(), showWorld() (+12 more)

### Community 102 - "Pluma de impacto"
Cohesion: 0.40
Nodes (4): impactVolume() [GLSL], plumeDensity() [GLSL], surfaceWorld() [GLSL], toView() [GLSL]

### Community 103 - "Fusão de superfícies"
Cohesion: 0.33
Nodes (5): composeImpact() [GLSL], addGrazingEmission() [GLSL], grazingEmission() [GLSL], giantRingDensity() [GLSL], composeSurface() [GLSL]

### Community 104 - "Inicialização e estilos"
Cohesion: 0.47
Nodes (4): loadingDialog, loadPlanetTextures(), runGameScripts(), startGame()

### Community 105 - "getPlanetRenderer"
Cohesion: 0.50
Nodes (8): getPlanetRenderer(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite(), openObservatory(), renderSurface(), updateSurfaceTour()

### Community 106 - "black-hole-cinema.js"
Cohesion: 0.19
Nodes (17): breakupDays(), ringExtent(), collapseSeconds, drawBlackHoleEncounter(), drawCollapse(), drawFallback(), drawHole(), drawLimit() (+9 more)

### Community 107 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 108 - "Verificação gráfica"
Cohesion: 0.19
Nodes (20): GRAVITATIONAL_CONSTANT_SI, SOLAR_MASS_KG, STEFAN_BOLTZMANN_SI, gameValidate(), projectileComposition(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS (+12 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.16
Nodes (12): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, assert, ejecta, flux (+4 more)

### Community 118 - "genesis.cjs"
Cohesion: 0.09
Nodes (15): assert, before, contact, elements, env, fs, shards, vm (+7 more)

### Community 119 - "stellarSystem"
Cohesion: 0.14
Nodes (32): availableCompanionName(), binaryMembers(), companionNumber(), describeSystem(), headOnApproach(), newCompanion(), nextCompanionId(), predictBinary() (+24 more)

### Community 120 - "ref_node_vm"
Cohesion: 0.05
Nodes (29): assert, env, fs, names, vm, assert, env, fs (+21 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "galaxy/coordinates.js"
Cohesion: 0.38
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 125 - "createClockController"
Cohesion: 0.42
Nodes (7): createLocalSimulation(), createTimePlayback(), getTimeWorker(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), updateAdaptiveTime()

### Community 126 - "stars/accretion.js"
Cohesion: 0.22
Nodes (20): captureInOrbit(), accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), encounterLimits(), massTransfer(), schwarzschildKm() (+12 more)

### Community 128 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "app/scene.js"
Cohesion: 0.31
Nodes (12): markBarycenter(), systemSpan(), createSceneController(), drawFocusedWorld(), drawScene(), focusedWorld(), home(), zoom() (+4 more)

### Community 133 - "units.js"
Cohesion: 0.14
Nodes (22): copy(), normal, simulateEncounter(), tangent, auPerDayToKmPerSecond(), auPerDayToMetersPerSecond(), degreesToRadians(), KM_PER_AU (+14 more)

### Community 134 - "stellar-lab.js"
Cohesion: 0.24
Nodes (21): agingTrackPoint(), predictAging(), activities, engulfedBodies(), luminositySolar(), predictExpansion(), predictExperiment(), predictStar() (+13 more)

### Community 135 - "kilonova-ejecta.js"
Cohesion: 0.29
Nodes (10): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), createKilonovaEjecta(), deposit(), drawFilaments() (+2 more)

### Community 136 - "createSessionController"
Cohesion: 0.42
Nodes (9): createSessionController(), body(), controls(), defaults(), experiment(), formatNumber(), open(), pickMode() (+1 more)

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "createCompactBodyPainter"
Cohesion: 0.36
Nodes (7): drawBlackHoleLight(), drawDisk(), lensedSky(), silhouette(), createCompactBodyPainter(), compactGlow(), drawCompactBody()

### Community 139 - "createProjectionController"
Cohesion: 0.22
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 141 - "conservation.cjs"
Cohesion: 0.22
Nodes (7): assert, before, initialEnergy, merger, near(), orbit, simulate()

### Community 142 - "preview-genesis.cjs"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

### Community 143 - "createStellarPlayer"
Cohesion: 0.39
Nodes (5): createStellarPlayer(), close(), play(), returnToLab(), showActions()

### Community 144 - "createExperimentsController"
Cohesion: 0.43
Nodes (5): createExperimentsController(), setSphereDose(), sphereHint(), spherePreview(), syncSphereDose()

### Community 145 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 146 - "calendar.js"
Cohesion: 0.40
Nodes (4): MILLISECONDS_PER_DAY, SIMULATION_EPOCH_MS, simulationClockFormatter, simulationDateFormatter

### Community 147 - "createHabitabilityController"
Cohesion: 0.50
Nodes (3): createHabitabilityController(), gameUpdate(), updateLifeFactors()

### Community 149 - "capture"
Cohesion: 0.40
Nodes (5): assert, bodyTexture(), capture(), captureStars(), checkStars()

## Knowledge Gaps
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `units.js` to `KM_PER_AU`, `planets/globe.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `stellar-launch.js`, `app/app.js`, `kilonova.cjs`, `Lançamento estelar`, `Modelo estelar`, `application/simulation.js`, `stellar-belt.js`, `domain/planets/climate.js`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `impact-playback.js`, `Interface de comparação`, `Prévia de detritos`, `Evolução prolongada`, `application/simulation.js`, `black-hole-cinema.js`, `stellar-merger.js`, `stellarSystem`, `stars/accretion.js`, `app/scene.js`, `stellar-lab.js`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `KM_PER_AU` be split into smaller, more focused modules?**
  _Cohesion score 0.14414414414414414 - nodes in this community are weakly interconnected._
- **Why does `createStellarPlayer()` connect `createStellarPlayer` to `stellar-lab.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `planets/globe.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0855094726062468 - nodes in this community are weakly interconnected._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.04081632653061224 - nodes in this community are weakly interconnected._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.13852813852813853 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._