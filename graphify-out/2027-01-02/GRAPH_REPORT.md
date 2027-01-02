# Graph Report - simulacao  (2027-01-02)

## Corpus Check
- 334 files · ~295,722 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3242 nodes · 7755 edges · 161 communities (143 shown, 18 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 210 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ed9f96f1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/app.js
- app/stellar-binary.js
- ease
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- encounter.js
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
- app/kilonova.js
- globe-controls.cjs
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- app/centauri.js
- impact-playback.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- conservation.cjs
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- surface-maps.cjs
- webgl.js
- collisions/collisions.js
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- stellar-feeding.js
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- modules.cjs
- kilonova-light.js
- deploy
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- meteors.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- standalone.cjs
- scripts
- Exoplanetas e órbitas
- galactic-strategy.cjs
- planets/lab.js
- application/simulation.js
- shader-giants.js
- centauri.cjs
- stellar-sky.cjs
- Publicação do simulador
- planets/planet-renderer.js
- Interface de civilizações
- app/scene.js
- stellar-binary.cjs
- simulation.d.ts
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- createNavigationController
- worldToSurface
- getPlanetRenderer
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- setupStellarLab
- assert
- Evolução prolongada
- createStellarPlayer
- mapVector
- Iluminação na GPU
- Comparação de trajetórias
- numeric-controls.cjs
- GalacticStarLayer
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- createCompactBodyPainter
- numeric-controls.js
- domain/planets/climate.js
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- units.cjs
- Validação gráfica
- surface-maps.cjs
- ref_node_vm
- build-pages.cjs
- galaxy/coordinates.js
- million-years.cjs
- stellar-surface.js
- test-planet-evolution.py
- genesis.cjs
- ref_node_path
- kilonova-orbit.js
- app/centauri.js
- effects
- assert
- copy
- earth-clouds.cjs
- stellar-merger.js
- repeated-meteors.cjs
- diagnostics.cjs
- application/comparison.js
- checkLaunch
- disk.js
- bake-surfaces.cjs
- shader-small-bodies.js
- assert
- supernova-gas.js
- inventory
- cloud-shock.cjs
- frame
- aftermath.js
- shader-contact-plume.js
- black-hole-browser.cjs
- preview-fracture.cjs
- shader-stellar-surface.js
- checkStellarEncounters
- isolatedPair
- preview-genesis.cjs
- units.js
- checkArrivals
- stellar-energy-browser.cjs
- gpu-aftermath.cjs
- kilonova-browser.cjs
- stellar-binary-browser.cjs

## God Nodes (most connected - your core abstractions)
1. `KM_PER_AU` - 52 edges
2. `getPlanetRenderer()` - 50 edges
3. `ease01()` - 49 edges
4. `PlanetRenderer` - 46 edges
5. `startApplication()` - 43 edges
6. `renderGlobe()` - 42 edges
7. `setupStellarBinary()` - 41 edges
8. `G` - 41 edges
9. `randomImpact()` - 40 edges
10. `stellarSystem()` - 36 edges

## Surprising Connections (you probably didn't know these)
- `pairOf()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-binary.cjs → src/domain/stars/stellar-pair.js
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `filteredIds()` --calls--> `searchCatalog()`  [EXTRACTED]
  tests/responsibilities.cjs → src/ui/app/galaxy-catalog.js

## Import Cycles
- None detected.

## Communities (161 total, 18 thin omitted)

### Community 0 - "app/app.js"
Cohesion: 0.08
Nodes (28): MILLISECONDS_PER_DAY, application, createGalaxyRenderer(), createGenesis(), createLab(), createOrbitComparison(), createPlanetRenderer(), startApplication() (+20 more)

### Community 1 - "app/stellar-binary.js"
Cohesion: 0.13
Nodes (35): binaryMembers(), companionNumber(), describePair(), describeSystem(), headOnApproach(), innerPerturbation(), newCompanion(), nextCompanionId() (+27 more)

### Community 2 - "ease"
Cohesion: 0.19
Nodes (19): breakupDays(), collapseSeconds, drawCollapse(), drawMatter(), swirl(), drawPlasma(), drawStellarFrame(), drawStellarOptics() (+11 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (54): airBody, airEffect, airEvent, airSim, airView, assert, atlasContext, bodyTexture() (+46 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.06
Nodes (39): createGlobeControls(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint() (+31 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.09
Nodes (21): assert, b, crater, damage(), earth(), effect, end, engine (+13 more)

### Community 8 - "encounter.js"
Cohesion: 0.16
Nodes (22): EARTH_MASS_IN_SOLAR_MASSES, availableCompanionName(), predictSupernova(), getBinaryProfiles(), chooseProfile(), initialize(), circle(), contactFraction (+14 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.21
Nodes (29): condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain(), debrisStructure(), giantShard() (+21 more)

### Community 11 - "Testes do renderizador"
Cohesion: 0.05
Nodes (33): assert, calls, canvas, constants, contextEvents, crop, crops, deformed (+25 more)

### Community 12 - "Teste visual de detritos"
Cohesion: 0.06
Nodes (28): accreting, assert, body, cold, contacts, context, crust, datedImpact (+20 more)

### Community 13 - "Configuração do projeto"
Cohesion: 0.13
Nodes (20): devDependencies, eslint@10.17.0, globals@17.15.1, knip@6.57.0, playwright-core@1.66.1, prettier@3.10.3, rollup@4.71.1, sharp@^0.35.6 (+12 more)

### Community 14 - "Testes interestelares"
Cohesion: 0.06
Nodes (29): assert, c, colony, combined, completed, copy, ctx, destination (+21 more)

### Community 15 - "GalaxyRenderer"
Cohesion: 0.12
Nodes (14): createCamera(), createProjection(), focus(), orbit(), overview(), pan(), releaseFocus(), updateCamera() (+6 more)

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
Cohesion: 0.18
Nodes (19): projectedBodyRadius(), separateStellarMarkers(), drawSystemLabels(), orbitColors, createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody() (+11 more)

### Community 20 - "app/kilonova.js"
Cohesion: 0.24
Nodes (22): kilonovaPower(), kilonovaScale(), neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), createKilonovaPainter(), frameSize() (+14 more)

### Community 21 - "globe-controls.cjs"
Cohesion: 0.11
Nodes (16): assert, env, first, free, fs, initial, larger, marker (+8 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (5): drawDebrisStreams(), loadEarthPixels(), lunarCrust(), noise(), PlanetRenderer

### Community 23 - "Pesquisa no laboratório"
Cohesion: 0.09
Nodes (24): act(), assert, baseline, body(), cold, context, deliverMarsCO2(), E (+16 more)

### Community 24 - "Regiões do céu"
Cohesion: 0.14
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

### Community 29 - "app/centauri.js"
Cohesion: 0.23
Nodes (20): getExoplanets(), getGalaxyRenderer(), getInitial(), getStarCatalog(), createDestination(), isCentauri(), systemNavigationSpeed(), createGalaxyController() (+12 more)

### Community 30 - "impact-playback.js"
Cohesion: 0.13
Nodes (24): getCollisions(), getLabProfiles(), spinVector(), drawEarthCanvas(), setSharedUniforms(), activeImpacts(), beginImpactFrame(), impactMaterial() (+16 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "benchmark.cjs"
Cohesion: 0.18
Nodes (6): assert, { chromium }, fs, measure(), os, { pathToFileURL }

### Community 34 - "Cinema de impactos"
Cohesion: 0.07
Nodes (31): airTarget, assert, behindLimb, commands, contact, earth, effect, entryEvent (+23 more)

### Community 35 - "conservation.cjs"
Cohesion: 0.22
Nodes (7): assert, before, initialEnergy, merger, near(), orbit, simulate()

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
Cohesion: 0.14
Nodes (20): decodeEarth(), asImage(), buildPlanetTextures(), fs, overviewMap(), path, staticDir, assert (+12 more)

### Community 41 - "webgl.js"
Cohesion: 0.09
Nodes (39): getLab(), getPlanetAssets(), blendView(), civilizationAppearance(), surfaceClimate(), surfaceFlood(), contactBounds(), ejectaSlabs() (+31 more)

### Community 42 - "collisions/collisions.js"
Cohesion: 0.13
Nodes (27): G, MAX_SCENARIO_DAYS, SOLAR_MASS_KG, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions (+19 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "stellar-feeding.js"
Cohesion: 0.20
Nodes (18): integrate(), accelerationsFor(), advanceAccretion(), drainDays, closestBinary(), donorStructure(), overflowPerDay(), stellarClass() (+10 more)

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

### Community 56 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

### Community 57 - "kilonova-light.js"
Cohesion: 0.29
Nodes (10): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), createKilonovaEjecta(), deposit(), drawFilaments() (+2 more)

### Community 58 - "deploy"
Cohesion: 0.07
Nodes (31): runs-on, steps, concurrency, environment, if, needs, permissions, runs-on (+23 more)

### Community 59 - "responsibilities.cjs"
Cohesion: 0.08
Nodes (28): exoplanetProperties(), createScenario(), exoplanets, galaxyNameOrder, indexCatalog(), matchesCatalogFilters(), normalize(), planetSummary() (+20 more)

### Community 62 - "meteors.js"
Cohesion: 0.22
Nodes (24): entryAtmosphere(), contactView(), drawContactSpray(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity() (+16 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.12
Nodes (14): assert, context, end, film, from, fs, millennium, orbitFilm (+6 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "standalone.cjs"
Cohesion: 0.08
Nodes (33): loadTextureDetail(), asciiPairs, decodePortableImage(), digit(), extraPairs, assert, checkPortable(), checkTextureBlocks() (+25 more)

### Community 67 - "scripts"
Cohesion: 0.14
Nodes (14): scripts, benchmark, build, check, format, format:check, lint, prebenchmark (+6 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.15
Nodes (12): assert, data, env, fs, invalid, jBody, jCopy, jSim (+4 more)

### Community 69 - "galactic-strategy.cjs"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "planets/lab.js"
Cohesion: 0.22
Nodes (24): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+16 more)

### Community 71 - "application/simulation.js"
Cohesion: 0.15
Nodes (34): addBody(), encounterBlackHole(), launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar() (+26 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.15
Nodes (12): EARTH_RADIUS_KM, giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL] (+4 more)

### Community 73 - "centauri.cjs"
Cohesion: 0.06
Nodes (31): centauriBodies(), centauriOrbit(), stateAt(), multipleBodies(), member(), orient(), batch, batchCatalog (+23 more)

### Community 74 - "stellar-sky.cjs"
Cohesion: 0.11
Nodes (16): assert, bodies, circumbinary, exact, far, first, group, inner (+8 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.03
Nodes (54): after, afterFeeding, approaching, bare, base, binary, broken, contact (+46 more)

### Community 76 - "planets/planet-renderer.js"
Cohesion: 0.18
Nodes (23): homeView(), pickSurface(), rotateView(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), viewMatrix(), diskPlayback() (+15 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.42
Nodes (9): getInterstellar(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization(), updateOutpost() (+1 more)

### Community 78 - "app/scene.js"
Cohesion: 0.22
Nodes (21): orbitalReference(), solarLabelAbove(), markBarycenter(), systemSpan(), feedingFrame(), createSceneController(), drawFocusedWorld(), drawScene() (+13 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.05
Nodes (38): aimed, assert, blackHole, center, collision, compactSystem, context, copy() (+30 more)

### Community 80 - "simulation.d.ts"
Cohesion: 0.06
Nodes (49): isKilonovaContact(), AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand (+41 more)

### Community 81 - "browser.cjs"
Cohesion: 0.21
Nodes (13): assert, checkEdition(), launchEarth(), checkFirstImpact(), checkStellarCamera(), checkSupernovaLight(), pixels(), sample() (+5 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "createNavigationController"
Cohesion: 0.35
Nodes (13): createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin(), selectBody() (+5 more)

### Community 86 - "worldToSurface"
Cohesion: 0.23
Nodes (11): tiltVector(), worldToSurface(), observeImpacts(), impactArmPaths(), trace(), impactEffect(), impactEnvelope(), drawStellarBelt() (+3 more)

### Community 87 - "getPlanetRenderer"
Cohesion: 0.17
Nodes (25): getPlanetRenderer(), drawSkyStars(), skyMarkers(), skyProjection(), ringExtent(), currentStarLabel(), createObservatoryController(), drawCometEnvelope() (+17 more)

### Community 88 - "shader-merging-surfaces.js"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "galaxy/galaxy-renderer.js"
Cohesion: 0.20
Nodes (20): drawBlackHole(), drawCanvasDisk(), CENTRAL_BLACK_HOLE, clamp(), randomSeed(), rotationRate(), armStrength(), generateStars() (+12 more)

### Community 91 - "Início de impactos"
Cohesion: 0.20
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "setupStellarLab"
Cohesion: 0.14
Nodes (35): SOLAR_RADIUS_KM, accretionAt(), interpolate(), stellarAdjustments(), adjust(), clamp(), agingTrackPoint(), predictAging() (+27 more)

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.14
Nodes (35): LIGHT_KM_PER_SECOND, METERS_PER_AU, SECONDS_PER_DAY, breaksMoon(), disperseRings(), hasRings(), startExposure(), startStellarEffects() (+27 more)

### Community 95 - "createStellarPlayer"
Cohesion: 0.39
Nodes (5): createStellarPlayer(), close(), play(), returnToLab(), showActions()

### Community 96 - "mapVector"
Cohesion: 0.19
Nodes (24): updateCatalog(), launchCollision(), releaseMoons(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody() (+16 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.16
Nodes (25): inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar, launch() (+17 more)

### Community 99 - "numeric-controls.cjs"
Cohesion: 0.13
Nodes (11): key(), append(), assert, earth, events, fields, form, fs (+3 more)

### Community 100 - "GalacticStarLayer"
Cohesion: 0.19
Nodes (6): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], GalacticStarLayer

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

### Community 105 - "createCompactBodyPainter"
Cohesion: 0.36
Nodes (7): drawBlackHoleLight(), drawDisk(), lensedSky(), silhouette(), createCompactBodyPainter(), compactGlow(), drawCompactBody()

### Community 106 - "numeric-controls.js"
Cohesion: 0.24
Nodes (12): maxPlaybackDaysPerSecond, adjustBodySize(), adjustComposition(), beginAdjustment(), binaryCurves, installNumericControls(), sync(), limits (+4 more)

### Community 107 - "domain/planets/climate.js"
Cohesion: 0.20
Nodes (30): absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), ensure(), flux(), formImpactMoon(), giant() (+22 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.20
Nodes (19): GRAVITATIONAL_CONSTANT_SI, STEFAN_BOLTZMANN_SI, gameValidate(), projectileComposition(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS, maxStellarEvents (+11 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 112 - "Tipos do navegador"
Cohesion: 0.33
Nodes (5): CatalogComponent, CentauriOrbit, CentauriStar, StarCatalog, Window

### Community 114 - "units.cjs"
Cohesion: 0.16
Nodes (12): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, assert, ejecta, flux (+4 more)

### Community 118 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 119 - "ref_node_vm"
Cohesion: 0.05
Nodes (26): assert, env, fs, names, vm, assert, env, fs (+18 more)

### Community 120 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 121 - "galaxy/coordinates.js"
Cohesion: 0.42
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 122 - "million-years.cjs"
Cohesion: 0.20
Nodes (8): assert, atLimit, ctx, fs, oldSystem, result, sim, vm

### Community 123 - "stellar-surface.js"
Cohesion: 0.40
Nodes (10): evolveTemperature(), areaMeters2(), damageLife(), depositPulse(), escapeGas(), evolveSurface(), rememberMelt(), removeDryGas() (+2 more)

### Community 125 - "genesis.cjs"
Cohesion: 0.12
Nodes (12): assert, checkAccretion(), fs, [mode, file], assert, before, contact, elements (+4 more)

### Community 126 - "ref_node_path"
Cohesion: 0.09
Nodes (18): buildOffline(), path, buildBrowserSources(), compile(), entries, fs, path, { rollup } (+10 more)

### Community 127 - "kilonova-orbit.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 128 - "app/centauri.js"
Cohesion: 0.28
Nodes (14): createLocalSimulation(), createTimePlayback(), getTimeWorker(), stellarViewSystem(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), stellarSpeedLimit() (+6 more)

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 133 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 134 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 135 - "diagnostics.cjs"
Cohesion: 0.31
Nodes (8): run(), assert, baseline, candidate, assert, compare(), median(), summarize()

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "disk.js"
Cohesion: 0.20
Nodes (9): diskShell(), main() [GLSL], peak() [GLSL], density() [GLSL], noise() [GLSL], smoothNoise() [GLSL], clouds() [GLSL], nurseries() [GLSL] (+1 more)

### Community 139 - "bake-surfaces.cjs"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 142 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 145 - "cloud-shock.cjs"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 149 - "black-hole-browser.cjs"
Cohesion: 0.38
Nodes (8): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult()

### Community 150 - "preview-fracture.cjs"
Cohesion: 0.29
Nodes (6): entries, flowEntries, flowTiles, fs, path, tiles

### Community 151 - "shader-stellar-surface.js"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 152 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 154 - "preview-genesis.cjs"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

### Community 155 - "units.js"
Cohesion: 0.12
Nodes (33): copy(), normal, simulateEncounter(), tangent, auPerDayToKmPerSecond(), auPerDayToMetersPerSecond(), degreesToRadians(), KM_PER_AU (+25 more)

### Community 156 - "checkArrivals"
Cohesion: 0.43
Nodes (7): assert, checkArrivals(), effects(), event(), focus(), sampleRings(), count()

### Community 157 - "stellar-energy-browser.cjs"
Cohesion: 0.62
Nodes (6): assert, checkCooling(), checkRestoredCurve(), checkThermalPreview(), earth(), showReadings()

### Community 158 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 159 - "kilonova-browser.cjs"
Cohesion: 0.60
Nodes (3): assert, checkKilonova(), sampleLight()

### Community 160 - "stellar-binary-browser.cjs"
Cohesion: 1.00
Nodes (3): assert, checkMultipleStars(), checkStellarBinary()

## Knowledge Gaps
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `units.js` to `app/app.js`, `app/stellar-binary.js`, `encounter.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `createBodiesController`, `kilonova.cjs`, `impact-playback.js`, `Lançamento estelar`, `collisions/collisions.js`, `stellar-feeding.js`, `meteors.js`, `planets/lab.js`, `application/simulation.js`, `Publicação do simulador`, `planets/planet-renderer.js`, `app/scene.js`, `stellar-binary.cjs`, `worldToSurface`, `getPlanetRenderer`, `setupStellarLab`, `Evolução prolongada`, `mapVector`, `numeric-controls.js`, `stellar-merger.js`, `application/comparison.js`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `app/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07897793263646923 - nodes in this community are weakly interconnected._
- **Why does `setupStellarLab()` connect `setupStellarLab` to `app/app.js`, `app/stellar-binary.js`, `encounter.js`, `app/kilonova.js`, `stellar-feeding.js`, `app/scene.js`, `getPlanetRenderer`, `createStellarPlayer`, `app/stellar-energy.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `app/stellar-binary.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12685560053981107 - nodes in this community are weakly interconnected._
- **Why does `G` connect `collisions/collisions.js` to `app/app.js`, `app/stellar-binary.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Corpos e rótulos`, `createBodiesController`, `kilonova.cjs`, `conservation.cjs`, `Lançamento estelar`, `stellar-feeding.js`, `stellar-multiple.cjs`, `modules.cjs`, `responsibilities.cjs`, `application/simulation.js`, `centauri.cjs`, `Publicação do simulador`, `stellar-binary.cjs`, `worldToSurface`, `setupStellarLab`, `Evolução prolongada`, `mapVector`, `units.cjs`, `app/centauri.js`, `units.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.03896103896103896 - nodes in this community are weakly interconnected._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06168831168831169 - nodes in this community are weakly interconnected._