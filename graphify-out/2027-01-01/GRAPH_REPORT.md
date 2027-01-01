# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 316 files · ~278,780 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3010 nodes · 7023 edges · 144 communities (129 shown, 15 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 199 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f100e63e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Clima e expansão interestelar
- simulation.d.ts
- stars/kilonova.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- portable-maps.cjs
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
- stellar-launch.js
- application/simulation.js
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- webgl.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- black-hole-cinema.js
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- impact-overlay.js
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
- surface-maps.cjs
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- domain/planets/climate.js
- validateNumber
- shader-giants.js
- preview-debris.cjs
- standalone.cjs
- Publicação do simulador
- commands.d.ts
- Interface de civilizações
- createImpactReportController
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- services.js
- kilonova-ejecta.js
- createProjectionController
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- stellar-merger.js
- assert
- Evolução prolongada
- reading
- mapVector
- Iluminação na GPU
- Comparação de trajetórias
- black-hole-lab.js
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- kilonova-orbit.js
- stellar-lab.js
- ref_node_assert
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
- supernova-gas.js
- test-planet-evolution.py
- app/app.js
- offline-html.cjs
- galaxy/coordinates.js
- repeated-meteors.cjs
- effects
- assert
- copy
- degreesToRadians
- build-pages.cjs
- ejecta-flow.cjs
- checkLaunch
- clamp
- ease
- shader-small-bodies.js
- comparison.cjs
- aftermath.js
- shader-contact-plume.js
- GalacticStarLayer

## God Nodes (most connected - your core abstractions)
1. `ease01()` - 49 edges
2. `getPlanetRenderer()` - 49 edges
3. `KM_PER_AU` - 47 edges
4. `PlanetRenderer` - 46 edges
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
- `checkLaunch()` --calls--> `stellarValues()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/domain/stars/model.js
- `pairOf()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-binary.cjs → src/domain/stars/stellar-pair.js
- `checkLaunch()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/domain/stars/stellar-pair.js

## Import Cycles
- None detected.

## Communities (144 total, 15 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.24
Nodes (20): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+12 more)

### Community 1 - "simulation.d.ts"
Cohesion: 0.06
Nodes (55): createComparison(), orbitaReferenceStep(), KM_PER_AU, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions (+47 more)

### Community 2 - "stars/kilonova.js"
Cohesion: 0.17
Nodes (28): kilonovaBalance(), kilonovaPower(), kilonovaScale(), referenceEjecta, neutronContact(), neutronKind(), neutronMassLimit, neutronOrbit() (+20 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (54): airBody, airEffect, airEvent, airSim, airView, assert, atlasContext, bodyTexture() (+46 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.07
Nodes (30): createGlobeControls(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint() (+22 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "portable-maps.cjs"
Cohesion: 0.25
Nodes (13): asciiPairs, decodePortableImage(), digit(), extraPairs, asciiDigit(), encodePortableImage(), textureFiles(), decodeMap() (+5 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.16
Nodes (43): getCollisions(), drawContactSpray(), condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain() (+35 more)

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
Nodes (19): createGenesis(), cameraMode(), close(), fail(), openCinema(), rate(), render(), start() (+11 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.04
Nodes (44): afterRepeat, assert, beforeLoad, changed, closePlanet, cold, companion, context (+36 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "getPlanetRenderer"
Cohesion: 0.18
Nodes (19): breakupDays(), projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels() (+11 more)

### Community 20 - "stellar-launch.js"
Cohesion: 0.17
Nodes (19): EARTH_MASS_IN_SOLAR_MASSES, predictSupernova(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma(), setupLaunch() (+11 more)

### Community 21 - "application/simulation.js"
Cohesion: 0.08
Nodes (40): updateCatalog(), encounterBlackHole(), launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar() (+32 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.05
Nodes (6): debrisDustSprite(), drawDebrisStreams(), loadEarthPixels(), hasActiveEffects(), PlanetRenderer, projectileImage()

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

### Community 30 - "webgl.js"
Cohesion: 0.14
Nodes (20): loadTextureDetail(), getPlanetAssets(), drawWarmupPixel(), finishGlobeProgram(), GlobeLinkError, hasTerrainMaps(), initializeGL(), initializePrograms() (+12 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "benchmark.cjs"
Cohesion: 0.10
Nodes (13): assert, { chromium }, fs, measure(), os, { pathToFileURL }, assert, frames (+5 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.08
Nodes (25): airTarget, assert, behindLimb, commands, contact, earth, effect, entryEvent (+17 more)

### Community 35 - "black-hole-cinema.js"
Cohesion: 0.20
Nodes (14): drawBlackHoleEncounter(), drawCollapse(), drawFallback(), drawHole(), drawLimit(), drawMatter(), drawStream(), drawTrajectory() (+6 more)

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

### Community 41 - "impact-overlay.js"
Cohesion: 0.22
Nodes (22): entryAtmosphere(), getLabProfiles(), contactView(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity() (+14 more)

### Community 42 - "ref_node_path"
Cohesion: 0.09
Nodes (17): path, entries, flowEntries, flowTiles, fs, path, tiles, fs (+9 more)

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
Cohesion: 0.14
Nodes (26): copy(), normal, simulateEncounter(), tangent, createLocalSimulation(), createTimePlayback(), getPlanetRenderer(), getTimeWorker() (+18 more)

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
Cohesion: 0.17
Nodes (26): getLab(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), contactBounds(), globeExtent(), globeResolution() (+18 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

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
Cohesion: 0.14
Nodes (43): auPerDayToMetersPerSecond(), absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), ensure(), flux(), formImpactMoon() (+35 more)

### Community 71 - "validateNumber"
Cohesion: 0.15
Nodes (32): addBody(), kmPerSecondToAuPerDay(), SOLAR_RADIUS_KM, isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), stellarProgress() (+24 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "preview-debris.cjs"
Cohesion: 0.22
Nodes (7): earth, env, fs, moon, sim, svg, vm

### Community 74 - "standalone.cjs"
Cohesion: 0.15
Nodes (15): assert, checkPortable(), checkTextureBlocks(), files, forbidden, fs, initial, launcher (+7 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "commands.d.ts"
Cohesion: 0.15
Nodes (13): AddBody, BodyInput, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions, ScreenRequest (+5 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.39
Nodes (10): getInterstellar(), getStarCatalog(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization() (+2 more)

### Community 78 - "createImpactReportController"
Cohesion: 0.18
Nodes (17): radiansToDegrees(), getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit(), updateReplacement() (+9 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.06
Nodes (33): stellarPair(), assert, center, collision, context, copy(), created, ellipse (+25 more)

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

### Community 85 - "services.js"
Cohesion: 0.21
Nodes (18): blendView(), viewMatrix(), impactCloud(), activeImpacts(), beginImpactFrame(), impactView(), observeImpacts(), sceneImpacts() (+10 more)

### Community 86 - "kilonova-ejecta.js"
Cohesion: 0.31
Nodes (9): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), deposit(), drawFilaments(), emissionTable() (+1 more)

### Community 87 - "createProjectionController"
Cohesion: 0.22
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

### Community 92 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.15
Nodes (34): LIGHT_KM_PER_SECOND, breaksMoon(), disperseRings(), startExposure(), startStellarEffects(), stellarReading(), trackStellarWorlds(), advanceStellarWorld() (+26 more)

### Community 95 - "reading"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "mapVector"
Cohesion: 0.25
Nodes (20): launchCollision(), releaseMoons(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody(), cross() (+12 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.15
Nodes (26): SOLAR_LUMINOSITY_W, inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar (+18 more)

### Community 99 - "black-hole-lab.js"
Cohesion: 0.21
Nodes (20): accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), massTransfer(), schwarzschildKm(), canApproach(), companion() (+12 more)

### Community 100 - "star-layer.js"
Cohesion: 0.10
Nodes (17): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskShell(), main() [GLSL] (+9 more)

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

### Community 105 - "kilonova-orbit.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 106 - "stellar-lab.js"
Cohesion: 0.18
Nodes (23): agingTrackPoint(), predictAging(), luminositySolar(), predictExperiment(), stellarValues(), setupStellarLab(), advance(), inputs() (+15 more)

### Community 107 - "ref_node_assert"
Cohesion: 0.12
Nodes (16): run(), assert, baseline, candidate, assert, checkAccretion(), fs, [mode, file] (+8 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.27
Nodes (15): gameValidate(), projectileComposition(), finite(), maxStellarEvents, frontsOf(), historyOf(), initialValues, limits (+7 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.12
Nodes (21): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, EARTH_RADIUS_KM, GRAVITATIONAL_CONSTANT_SI, METERS_PER_AU (+13 more)

### Community 118 - "genesis.cjs"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 119 - "stellar-pair.js"
Cohesion: 0.12
Nodes (40): auPerDayToKmPerSecond(), availableCompanionName(), describeSystem(), headOnApproach(), predictBinary(), stellarSystem(), getBinaryProfiles(), ringExtent() (+32 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 125 - "app/app.js"
Cohesion: 0.10
Nodes (28): MILLISECONDS_PER_DAY, isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createOrbitComparison(), createPlanetRenderer() (+20 more)

### Community 126 - "offline-html.cjs"
Cohesion: 0.29
Nodes (4): compressedScripts, fs, { gzipSync }, path

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.38
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "degreesToRadians"
Cohesion: 0.19
Nodes (19): degreesToRadians(), pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector() (+11 more)

### Community 133 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 134 - "ejecta-flow.cjs"
Cohesion: 0.33
Nodes (4): assert, context, fs, vm

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "clamp"
Cohesion: 0.80
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

### Community 139 - "ease"
Cohesion: 0.30
Nodes (15): createCompactBodyPainter(), compactGlow(), drawCompactBody(), createKilonovaEjecta(), createKilonovaPainter(), frameSize(), createSupernovaFrame(), drawCollapse() (+7 more)

### Community 145 - "comparison.cjs"
Cohesion: 0.25
Nodes (4): assert, env, fs, vm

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

- **Why does `KM_PER_AU` connect `simulation.d.ts` to `laboratory/lab-ui.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `getPlanetRenderer`, `stellar-launch.js`, `application/simulation.js`, `kilonova.cjs`, `black-hole-cinema.js`, `Lançamento estelar`, `impact-overlay.js`, `getPlanetRenderer`, `planets/globe.js`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `services.js`, `stellar-merger.js`, `Evolução prolongada`, `mapVector`, `black-hole-lab.js`, `stellar-lab.js`, `Recursos da GPU`, `stellar-pair.js`, `app/app.js`, `degreesToRadians`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `simulation.d.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05701592002961866 - nodes in this community are weakly interconnected._
- **Why does `rollup` connect `Configuração do projeto` to `application/simulation.js`, `ref_node_vm`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.03896103896103896 - nodes in this community are weakly interconnected._
- **Why does `startApplication()` connect `app/app.js` to `getPlanetRenderer`, `Catálogo galáctico`, `getPlanetRenderer`, `Navegação da interface`, `Interface de civilizações`, `createImpactReportController`, `createProjectionController`, `stellar-lab.js`, `stellar-pair.js`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07439613526570048 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._