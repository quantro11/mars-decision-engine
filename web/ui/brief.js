// Mission Reconnaissance Brief payload builder, printable HTML formatter, and JSON exporter.
(function (global) {
  'use strict';

  const VEHICLE_LABEL_EN = { mini_rover: 'Mini rover', lab_rover: 'Lab rover', manned_rover: 'Manned rover' };
  const VEHICLE_LABEL_TR = { mini_rover: 'Mini gezgin', lab_rover: 'Lab gezgini', manned_rover: 'İnsanlı gezgin' };

  function buildBriefPayload(ctx) {
    const { S, W, flatShare, cellValues, blockValues, nearestRegion } = ctx;
    const SCORING = ctx.SCORING || global.SCORING;
    const STORM = ctx.STORM || global.STORM;
    const FMT = ctx.FMT || global.MDE_FMT;
    const wn = SCORING.normalize(S.weights);

    const cands = S.candidates.map((c, i) => {
      const v = blockValues(c.x, c.y, c.blockPx), nr = nearestRegion(v.lat, v.lon);
      const ice = SCORING.calcIceAccess(v.ice, S.iceBand);
      const terrain = SCORING.calcTerrainClass(v.slope, v.rough);
      const flat = flatShare ? flatShare(c.x, c.y, c.blockPx) : 0;
      const radB = SCORING.radDoseBand ? SCORING.radDoseBand(v.elev, v.slope || 0) : { nominal: SCORING.radDoseMsvYr(v.elev, v.slope || 0), uncMsvYr: 44 };
      const ci = (c.robust != null && SCORING.wilson95CI) ? SCORING.wilson95CI(Math.round(c.robust * 100), 100) : null;
      return {
        rank: i + 1,
        designation: FMT.candidateName(v.lat, v.lon, nr),
        hls2015_ez: !!(nr.region.ez && nr.distDeg < 6),
        lat_deg: +v.lat.toFixed(2),
        lon_deg: +v.lon.toFixed(2),
        suitability_score: +c.score.toFixed(3),
        robust_pct: c.robust != null ? Math.round(c.robust * 100) : null,
        robust_ci95_pct: ci ? [Math.round(ci[0] * 100), Math.round(ci[1] * 100)] : null,
        monte_carlo_runs: 100,
        elev_m: Math.round(v.elev),
        slope_p90_deg: +v.slope.toFixed(1),
        swim_ice_consistency: v.ice === null ? null : +v.ice.toFixed(2),
        swim_data_status: v.ice === null ? 'NO_DATA' : 'MEASURED',
        ice_access: ice.status,
        landing_slope_share_le5deg: +flat.toFixed(2),
        roughness_m: Math.round(v.rough),
        regional_terrain_class: terrain.terrainClass,
        tes_thermal_inertia: v.ti === null ? null : Math.round(v.ti),
        bekker_terramechanics: SCORING.calcBekkerTerramechanics ? SCORING.calcBekkerTerramechanics(v.ti) : null,
        atmo_column_gcm2: +SCORING.atmoColumnGcm2(v.elev).toFixed(1),
        gcr_dose_msv_yr: Math.round(radB.nominal),
        gcr_uncertainty_msv_yr: Math.round(radB.uncMsvYr),
        nocturnal_temp_c: STORM.surfaceTempC(v.lat, S.crisis.ls, v.ti, v.elev).night,
        thermal_heating_kw: STORM.thermalDemandKw(v.lat, S.crisis.ls, v.ti, v.elev),
        mars_trek_url: FMT.trekUrl(v.lat, v.lon),
      };
    });

    const selCell = S.selected ? (() => {
      const v = cellValues(S.selected.x, S.selected.y);
      const nr = nearestRegion(v.lat, v.lon);
      return {
        region: nr.region.name,
        lat_deg: +v.lat.toFixed(2),
        lon_deg: +v.lon.toFixed(2),
        score: +S.score[S.selected.y * W + S.selected.x].toFixed(3),
        elev_m: Math.round(v.elev),
        slope_deg: +v.slope.toFixed(1),
        ice: v.ice === null ? null : +v.ice.toFixed(2),
        ti: v.ti === null ? null : Math.round(v.ti),
        gcr_dose_msv_yr: Math.round(SCORING.radDoseMsvYr(v.elev, v.slope || 0)),
      };
    })() : null;

    const crisisSite = S.crisis.site || (S.candidates[0] ? { x: S.candidates[0].x, y: S.candidates[0].y } : { x: W >> 1, y: 512 });
    const cv = cellValues(crisisSite.x, crisisSite.y), cnr = nearestRegion(cv.lat, cv.lon);
    const spe = SCORING.calcSPE(cv.elev, S.crisis.regolith ?? 1.5);
    const briefTau0 = typeof STORM.baselineTau === 'function' ? STORM.baselineTau(cv.lat, cv.lon, S.crisis.ls, cv.elev) : 0.5;
    const briefClim = typeof STORM.dustClimAt === 'function' ? STORM.dustClimAt(cv.lat, cv.lon, S.crisis.ls, cv.elev) : null;
    const sim = STORM.simulate({
      lat: cv.lat, ls: S.crisis.ls, ti: cv.ti, elev: cv.elev, panelArea: S.crisis.area, efficiency: 0.2,
      consumption: S.crisis.cons, capacity: S.crisis.batt, kilopower: S.crisis.kp, sols: 120,
      storm: { tau0: briefTau0, tauPeak: Math.max(S.crisis.tauPeak, briefTau0), startSol: 20, riseSols: 10, holdSols: 40, decaySols: 30 },
    });
    const mlDust = STORM.predictDustML ? STORM.predictDustML({
      lat: cv.lat, lon: cv.lon, elev: cv.elev, slope: cv.slope, ti: cv.ti, dust: cv.dust,
      ls: S.crisis.ls, tauPeak: S.crisis.tauPeak, telemetryRegime: S.crisis.mlRegime || 'auto',
    }) : null;

    return {
      generated_at: new Date().toISOString(),
      system: 'Quantro Q-11 Mars Autonomous Reconnaissance & Flight Engine (Martiap MDE-3.0)',
      architect: 'Quantro Flight Systems',
      architecture_preset: S.preset || 'custom',
      scoring_aggregation: S.agg || 'sum',
      hard_constraints_hls2015: S.hard,
      swim_ice_horizon: S.iceBand,
      normalized_weights: Object.fromEntries(Object.entries(wn).map(([k, v]) => [k, +v.toFixed(3)])),
      top_candidates: cands,
      selected_site: selCell,
      tactical_16km2_analysis: (S.tacticalAnalysis && S.tacticalAnalysis.ok && global.MDE_TACTICAL_EVA_ENGINE)
        ? global.MDE_TACTICAL_EVA_ENGINE.exportAnalysisJSON(S.tacticalAnalysis)
        : null,
      traverse_plan: S.route.safe && S.route.safe.ok ? {
        travel_mode: S.route.travelMode || 'rover',
        direct_km: +S.route.straight.stats.km.toFixed(1),
        direct_max_slope_deg: +S.route.straight.stats.maxSlope.toFixed(1),
        astar_safe_km: +S.route.safe.stats.km.toFixed(1),
        astar_max_slope_deg: +S.route.safe.stats.maxSlope.toFixed(1),
        ascent_m: S.route.safe.stats.totalAscentM || 0,
        descent_m: S.route.safe.stats.totalDescentM || 0,
        hazard_zones: S.route.safe.stats.hazardZones || null,
        return_route: S.route.safe.stats.returnRoute || null,
        astar_dust_trap_km: +(S.route.safe.stats.dustKm || 0).toFixed(1),
        astar_mean_roughness_m: Math.round(S.route.safe.stats.meanRough || 0),
        candidate_rest_stops: S.route.safe.stats.safeHavens || [],
        speed_km_per_sol: S.route.speed,
        vehicle_class: S.route.vehicle || null,
        driving_hours_per_sol: S.route.driveH != null ? S.route.driveH : null,
        foot_eva_pace_km_h: 2.4,
        eva_stats: S.route.safe.stats.evaStats || null,
      } : null,
      layer_provenance: SCORING.LAYER_PROVENANCE || [],
      dust_storm_simulation: {
        station_region: cnr.region.name,
        lat_deg: +cv.lat.toFixed(2),
        season_ls_deg: S.crisis.ls,
        season_name: STORM.seasonName(S.crisis.ls),
        tau_peak: S.crisis.tauPeak,
        tau_before_storm: briefTau0,
        measured_dust_climatology: briefClim ? { typical_tau: briefClim.meanTau, dusty_day_tau_p90: briefClim.p90Tau, storm_haze_sol_fraction: briefClim.fDust, source: `Montabone et al. CDOD, ${briefClim.years}` } : null,
        nocturnal_surface_cold_c: STORM.surfaceTempC(cv.lat, S.crisis.ls, cv.ti, cv.elev).night,
        hab_heating_baseline_kw: STORM.thermalDemandKw(cv.lat, S.crisis.ls, cv.ti, cv.elev),
        spe_design_basis_assumption: {
          unshielded_dose_msv: spe.unshieldedDoseMsv,
          regolith_cover_m: +(S.crisis.regolith ?? 1.5).toFixed(1),
          shielded_dose_msv: spe.shieldedDoseMsv,
          required_trench_depth_m: spe.requiredRegolithM,
          survival_status: spe.survivalStatus,
        },
        panel_area_m2: S.crisis.area,
        kilopower_units: S.crisis.kp,
        survives_blackout: sim.blackoutSol === null,
        blackout_sol: sim.blackoutSol,
        thermal_freeze_sol: sim.freezeSol,
        min_hab_interior_c: sim.minHabTemp,
        post_storm_dust_loss_pct: sim.postStormSolarLossPct,
        min_battery_kwh: Math.round(sim.minBatt),
        ml_dust_forecast: mlDust ? {
          model: mlDust.modelVersion,
          cadence_sec: mlDust.cadenceSec,
          validated: false,
          note: 'Hand-tuned heuristic risk index (0-100), not a trained or validated model.',
          primary_corridor: mlDust.features.primaryCorridor,
          bagnold_ratio: mlDust.features.bagnoldRatio,
          p_vortex_1m_pct: mlDust.horizons.h1m.probPct,
          p_saltation_6m_pct: mlDust.horizons.h6m.probPct,
          p_pbl_15m_pct: mlDust.horizons.h15m.probPct,
          p_regional_1sol_pct: mlDust.horizons.h1sol.probPct,
          alert_level: mlDust.alertLevel,
        } : null,
      },
    };
  }

  function buildGeoJSON(ctx) {
    const { S, W, flatShare, cellValues, blockValues, nearestRegion } = ctx;
    const SCORING = ctx.SCORING || global.SCORING;
    const FMT = ctx.FMT || global.MDE_FMT;
    const L = ctx.L || {};
    const lonOf = ctx.lonOfCol || L.lonOfCol || ((x) => -180 + (x + 0.5) * 360 / W);
    const latOf = ctx.latOfRow || L.latOfRow || ((y) => 90 - (y + 0.5) * 180 / (L.height || (W / 2)));
    const features = [];

    (S.candidates || []).forEach((c, i) => {
      const v = blockValues(c.x, c.y, c.blockPx), nr = nearestRegion(v.lat, v.lon);
      const ice = SCORING.calcIceAccess(v.ice, S.iceBand);
      const flat = flatShare ? flatShare(c.x, c.y, c.blockPx) : 0;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [+v.lon.toFixed(4), +v.lat.toFixed(4)] },
        properties: {
          feature_type: 'candidate_site',
          rank: i + 1,
          designation: FMT.candidateName(v.lat, v.lon, nr),
          hls2015_ez: !!(nr.region.ez && nr.distDeg < 6),
          suitability_score: +c.score.toFixed(3),
          robust_pct: c.robust != null ? Math.round(c.robust * 100) : null,
          elev_m: Math.round(v.elev),
          slope_p90_deg: +v.slope.toFixed(1),
          ice_access: ice.status,
          landing_slope_share_le5deg: +flat.toFixed(2),
          tes_thermal_inertia: v.ti === null ? null : Math.round(v.ti),
        bekker_terramechanics: SCORING.calcBekkerTerramechanics ? SCORING.calcBekkerTerramechanics(v.ti) : null,
          gcr_dose_msv_yr: Math.round(SCORING.radDoseMsvYr(v.elev, v.slope || 0)),
          mars_trek_url: FMT.trekUrl(v.lat, v.lon),
        },
      });
    });

    if (S.selected) {
      const v = cellValues(S.selected.x, S.selected.y), nr = nearestRegion(v.lat, v.lon);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [+v.lon.toFixed(4), +v.lat.toFixed(4)] },
        properties: {
          feature_type: 'selected_site',
          region: nr.region.name,
          score: S.score ? +S.score[S.selected.y * W + S.selected.x].toFixed(3) : null,
          elev_m: Math.round(v.elev),
          slope_deg: +v.slope.toFixed(1),
          ice: v.ice === null ? null : +v.ice.toFixed(2),
          ti: v.ti === null ? null : Math.round(v.ti),
          gcr_dose_msv_yr: Math.round(SCORING.radDoseMsvYr(v.elev, v.slope || 0)),
        },
      });
    }

    if (S.crisis && S.crisis.site) {
      const cv = cellValues(S.crisis.site.x, S.crisis.site.y), cnr = nearestRegion(cv.lat, cv.lon);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [+cv.lon.toFixed(4), +cv.lat.toFixed(4)] },
        properties: {
          feature_type: 'crisis_station',
          region: cnr.region.name,
          tau_peak: S.crisis.tauPeak,
          panel_area_m2: S.crisis.area,
          kilopower_units: S.crisis.kp,
        },
      });
    }

    if (S.route && S.route.safe && S.route.safe.ok && Array.isArray(S.route.safe.path) && S.route.safe.path.length >= 2) {
      const pathW = (L && L.width) || W;
      const segments = [[]];
      let prevLon = null;
      for (const pt of S.route.safe.path) {
        let px, py;
        if (typeof pt === 'number') { py = (pt / pathW) | 0; px = pt - py * pathW; }
        else if (Array.isArray(pt)) { px = pt[0]; py = pt[1]; }
        else { px = pt.x; py = pt.y; }
        const lon = +lonOf(px).toFixed(4), lat = +latOf(py).toFixed(4);
        if (prevLon !== null && Math.abs(lon - prevLon) > 180) segments.push([]);
        segments[segments.length - 1].push([lon, lat]);
        prevLon = lon;
      }
      const cleanSegs = segments.filter(s => s.length >= 2);
      if (cleanSegs.length) {
        const st = S.route.safe.stats, dir = S.route.straight && S.route.straight.stats;
        features.push({
          type: 'Feature',
          geometry: cleanSegs.length === 1
            ? { type: 'LineString', coordinates: cleanSegs[0] }
            : { type: 'MultiLineString', coordinates: cleanSegs },
          properties: {
            feature_type: 'astar_safe_route',
            astar_safe_km: +st.km.toFixed(1),
            astar_max_slope_deg: +st.maxSlope.toFixed(1),
            astar_dust_trap_km: +(st.dustKm || 0).toFixed(1),
            direct_km: dir ? +dir.km.toFixed(1) : null,
            direct_max_slope_deg: dir ? +dir.maxSlope.toFixed(1) : null,
            speed_km_per_sol: S.route.speed,
            vehicle_class: S.route.vehicle || null,
          },
        });
      }
    }

    if (S.tacticalAnalysis && S.tacticalAnalysis.ok && global.MDE_TACTICAL_EVA_ENGINE) {
      const tacGeo = global.MDE_TACTICAL_EVA_ENGINE.exportAnalysisGeoJSON(S.tacticalAnalysis);
      if (tacGeo && Array.isArray(tacGeo.features)) {
        for (const f of tacGeo.features) features.push(f);
      }
    }

    return {
      type: 'FeatureCollection',
      metadata: {
        system: 'Martiap (MDE-3.0)',
        crs_note: 'IAU Mars 2000 planetocentric lon/lat mapped to RFC 7946 [lon, lat]',
        generated_at: new Date().toISOString(),
        preset: S.preset || 'custom',
      },
      features,
    };
  }

  function renderBriefHTML(p, fmt, langArg) {
    const FMT = fmt || global.MDE_FMT;
    const esc = FMT.escHtml || ((t) => String(t ?? ''));
    const i18n = global.MDE_I18N || (typeof globalThis !== 'undefined' ? globalThis.MDE_I18N : null);
    const lang = langArg || (i18n && i18n.getLang ? i18n.getLang() : 'en');
    const tr = lang === 'tr';
    const trDom = (v) => (tr && i18n && i18n.trDomain ? i18n.trDomain(v, lang) : v);
    const top = p.top_candidates[0], ds = p.dust_storm_simulation;
    const prov = Array.isArray(p.layer_provenance) ? p.layer_provenance : [];
    const robStr = (c) => {
      if (c.robust_pct === null) return '—';
      return c.robust_ci95_pct ? `${c.robust_pct}% (CI ${c.robust_ci95_pct[0]}–${c.robust_ci95_pct[1]}%)` : `${c.robust_pct}%`;
    };
    return `
      <div class="brief-meta">
        <div class="brief-kpi"><span>${tr ? 'Görev Profili' : 'Mission Profile'}</span><b>${esc(p.architecture_preset.toUpperCase())} (${p.scoring_aggregation === 'geo' ? 'GEO' : 'SUM'})</b></div>
        <div class="brief-kpi"><span>${tr ? 'Birincil Aday' : 'Primary Candidate'}</span><b>${top ? esc(top.designation.split(' ·')[0]) : 'N/A'}</b></div>
        <div class="brief-kpi"><span>${tr ? 'GCR Dozu (±%18.8) / Buz' : 'GCR Dose (±18.8%) / Ice'}</span><b>${top ? `${top.gcr_dose_msv_yr} ± ${top.gcr_uncertainty_msv_yr || 44} mSv/${tr ? 'yıl' : 'yr'} · ${esc(trDom(top.ice_access))}` : '—'}</b></div>
        <div class="brief-kpi"><span>${tr ? 'Fırtına Dayanımı' : 'Storm Survival'} (τ=${ds.tau_peak})</span><b class="${ds.survives_blackout ? 'ok' : 'bad'}">${ds.survives_blackout ? (tr ? 'NOMİNAL' : 'NOMINAL') : (tr ? 'KESİNTİ SOL ' : 'BLACKOUT SOL ') + ds.blackout_sol}</b></div>
      </div>
      <h3>${tr ? '1. İlk 5 Keşif Adayı (2°×2° Bölge Ortalamaları, ≥800 km Ara)' : '1. Top-5 Reconnaissance Candidates (2°×2° Regional Means, ≥800 km Sep)'}</h3>
      <table class="tbl">
        <thead>
          <tr><th>${tr ? 'Sıra' : 'Rank'}</th><th>${tr ? 'Bölge Adı' : 'Region Designation'}</th><th>${tr ? 'Koordinat' : 'Coordinates'}</th><th>${tr ? 'Skor' : 'Score'}</th><th>${tr ? 'Rakım' : 'Elev'}</th><th>${tr ? 'Eğim' : 'Slope'}</th><th>${tr ? '≤5° Hücre' : '≤5° Cells'}</th><th>${tr ? 'Buz Tutarlılığı' : 'Ice Access'}</th><th>TES TI</th><th>${tr ? 'GCR Dozu' : 'GCR Dose'}</th><th>${tr ? 'Sağlamlık (N=100)' : 'Robust (N=100)'}</th></tr>
        </thead>
        <tbody>
          ${p.top_candidates.map(c => `<tr>
            <td><b>#0${c.rank}</b></td>
            <td><a href="${esc(c.mars_trek_url)}" target="_blank" rel="noopener">${esc(c.designation)}</a> ${c.hls2015_ez ? '<span class="flag ez">HLS-EZ</span>' : ''}</td>
            <td><code>${esc(FMT.fmtLat(c.lat_deg))}, ${esc(FMT.fmtLon(c.lon_deg))}</code></td>
            <td><b>${c.suitability_score.toFixed(2)}</b></td>
            <td>${c.elev_m} m</td>
            <td>${c.slope_p90_deg}°</td>
            <td>${Math.round((c.landing_slope_share_le5deg ?? 0) * 100)}%</td>
            <td>${c.swim_data_status === 'NO_DATA' ? (tr ? 'VERİ YOK (±60°)' : 'NO_DATA (±60°)') : esc(trDom(c.ice_access))}</td>
            <td>${c.tes_thermal_inertia === null ? '—' : c.tes_thermal_inertia + ' tiu'}</td>
            <td>${c.gcr_dose_msv_yr} ± ${c.gcr_uncertainty_msv_yr || 44} mSv/${tr ? 'yıl' : 'yr'}</td>
            <td>${robStr(c)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <div class="modal-grid mt-sm">
        <div>
          <h3>${tr ? '2. Taktik EVA (16 km² Rover) & Yüzey Rotası' : '2. Tactical EVA (16 km² Rover) &amp; Traverse'}</h3>
          ${p.tactical_16km2_analysis ? (() => {
            const t16 = p.tactical_16km2_analysis;
            const s16 = t16.summary || {};
            const v16 = t16.vehicle || {};
            return `<p><b>16 km² Tactical EVA (${esc(t16.dataMode)})</b> — Center <code>${t16.location.latDeg}°, ${t16.location.lon180}°</code> · Vehicle <code>${esc(v16.name || v16.classId)}</code> (limit <code>${v16.slopeLimitDeg ? v16.slopeLimitDeg.value : ''}°</code>) · Score Mean/Min/Max <code>${s16.meanScore}/${s16.minScore}/${s16.maxScore}</code> · Power mean <code>${s16.domainMeans ? Math.round(s16.domainMeans.power) : '—'}</code>${s16.powerDeficit ? ' (DEFICIT VETO)' : ''} · Impassable <code>${s16.impassablePct}%</code> · Limiting factor: <b>${esc(s16.limitingFactorLabel || '')}</b>${t16.fieldMeasurements && t16.fieldMeasurements.length ? ` · Field pts: <code>${t16.fieldMeasurements.length}</code>` : ''}.</p>`;
          })() : ''}
          ${p.traverse_plan ? (tr
            ? `<p><b>Mod: ${p.traverse_plan.travel_mode === 'marswalk' ? 'Yaya EVA (2.4 km/sa)' : `${VEHICLE_LABEL_TR[p.traverse_plan.vehicle_class] || 'Basınçlı Rover'} (${p.traverse_plan.speed_km_per_sol} km/sol)`}:</b> A* çoklu-tehlike koridoru <b>${p.traverse_plan.astar_safe_km} km</b> (+${p.traverse_plan.ascent_m}/-${p.traverse_plan.descent_m} m, azami eğim <code>${p.traverse_plan.astar_max_slope_deg}°</code>${p.traverse_plan.hazard_zones ? `, ${esc(p.traverse_plan.hazard_zones.summary)}` : ''}, dönüş rotası <code>${p.traverse_plan.return_route ? p.traverse_plan.return_route.returnKm + ' km' : '—'}</code>) vs. kuş uçuşu <b>${p.traverse_plan.direct_km} km</b> (azami eğim <code>${p.traverse_plan.direct_max_slope_deg}°</code>).</p>`
            : `<p><b>Mode: ${p.traverse_plan.travel_mode === 'marswalk' ? 'Foot EVA (2.4 km/h)' : `${VEHICLE_LABEL_EN[p.traverse_plan.vehicle_class] || 'Pressurized Rover'} (${p.traverse_plan.speed_km_per_sol} km/sol)`}:</b> A* multi-hazard corridor <b>${p.traverse_plan.astar_safe_km} km</b> (+${p.traverse_plan.ascent_m}/-${p.traverse_plan.descent_m} m, max grade <code>${p.traverse_plan.astar_max_slope_deg}°</code>${p.traverse_plan.hazard_zones ? `, ${esc(p.traverse_plan.hazard_zones.summary)}` : ''}, return route <code>${p.traverse_plan.return_route ? p.traverse_plan.return_route.returnKm + ' km' : '—'}</code>) vs. direct great-circle <b>${p.traverse_plan.direct_km} km</b> (max grade <code>${p.traverse_plan.direct_max_slope_deg}°</code>).</p>`)
          : `<p class="help">${tr ? 'Etkin rota seçilmedi. Rota telemetrisi eklemek için Modül II (Rover rotası) sekmesini kullanın.' : 'No active traverse waypoints designated. Switch to Module II (Rover Route) to include path telemetry.'}</p>`}
        </div>
        <div>
          <h3>${tr ? '3. Küresel Toz Fırtınası, Toz Riski İndeksi ve Ağustos 1972 Sınıfı SPE Siperleme' : '3. Global Dust-Storm, Dust-Risk Index &amp; August-1972-Class SPE Shielding'}</h3>
          <p>${tr
            ? `<b>${esc(ds.station_region)}</b> (<code>${esc(FMT.fmtLat(ds.lat_deg))}</code>) istasyonunda <b>L<sub>s</sub> = ${ds.season_ls_deg}°</b> (${esc(trDom(ds.season_name))}), tepe <code>τ = ${ds.tau_peak}</code>, ${ds.panel_area_m2} m² güneş paneli + ${ds.kilopower_units} Kilopower (10 kWe): <b>${ds.survives_blackout ? 'Üs hayatta kalır (min rezerv ' + ds.min_battery_kwh + ' kWh, min iç sıcaklık ' + ds.min_hab_interior_c + '°C)' : 'Sol ' + ds.blackout_sol + ' gününde kesinti' + (ds.thermal_freeze_sol !== null ? ' · 0°C altı Sol ' + ds.thermal_freeze_sol : '')}</b>. ${ds.spe_design_basis_assumption.regolith_cover_m} m regolit altında <b>Ağustos 1972 sınıfı SPE (King fit, Orion CEV tasarım temeli, NASA NTRS 20140000593)</b> dozu: <code>${ds.spe_design_basis_assumption.shielded_dose_msv} mSv</code> (${esc(trDom(ds.spe_design_basis_assumption.survival_status))}).`
            : `Simulated at <b>${esc(ds.station_region)}</b> (<code>${esc(FMT.fmtLat(ds.lat_deg))}</code>) during <b>L<sub>s</sub> = ${ds.season_ls_deg}°</b> (${esc(ds.season_name)}), peak <code>τ = ${ds.tau_peak}</code>, ${ds.panel_area_m2} m² array + ${ds.kilopower_units} Kilopower unit(s, 10 kWe design target): <b>${ds.survives_blackout ? 'Base survives (min reserve ' + ds.min_battery_kwh + ' kWh, min habitat temp ' + ds.min_hab_interior_c + '°C)' : 'Blackout on Sol ' + ds.blackout_sol + (ds.thermal_freeze_sol !== null ? ' · below 0°C Sol ' + ds.thermal_freeze_sol : '')}</b>. Design-basis <b>August-1972-class SPE (King fit, Orion CEV design basis, NASA NTRS 20140000593)</b> behind ${ds.spe_design_basis_assumption.regolith_cover_m} m regolith: <code>${ds.spe_design_basis_assumption.shielded_dose_msv} mSv</code> (${esc(ds.spe_design_basis_assumption.survival_status)}).`}</p>
          ${ds.ml_dust_forecast ? (tr
            ? `<p><b>Toz kalkışı risk indeksi (sezgisel, doğrulanmamış; 0–100):</b> +1 dk Vorteks <code>${ds.ml_dust_forecast.p_vortex_1m_pct}</code> · +6 dk Saltasyon <code>${ds.ml_dust_forecast.p_saltation_6m_pct}</code> · +15 dk PBL <code>${ds.ml_dust_forecast.p_pbl_15m_pct}</code> · +1–3 Sol Bölgesel (MDAD) <code>${ds.ml_dust_forecast.p_regional_1sol_pct}</code> (Koridor: ${esc(ds.ml_dust_forecast.primary_corridor)}, u<sub>*</sub>/u<sub>*t</sub>=${ds.ml_dust_forecast.bagnold_ratio}).</p>`
            : `<p><b>Dust-lifting risk index (heuristic, not validated; 0–100):</b> +1 min Vortex <code>${ds.ml_dust_forecast.p_vortex_1m_pct}</code> · +6 min Saltation <code>${ds.ml_dust_forecast.p_saltation_6m_pct}</code> · +15 min PBL <code>${ds.ml_dust_forecast.p_pbl_15m_pct}</code> · +1–3 Sol Regional (MDAD) <code>${ds.ml_dust_forecast.p_regional_1sol_pct}</code> (Corridor: ${esc(ds.ml_dust_forecast.primary_corridor)}, u<sub>*</sub>/u<sub>*t</sub>=${ds.ml_dust_forecast.bagnold_ratio}).</p>`) : ''}
        </div>
      </div>
      ${prov.length ? `
        <h3 class="mt-sm">${tr ? '4. Bilimsel Veri Seti İzlenebilirliği (Ürün Kodları, CRS ve Çözünürlük)' : '4. Scientific Dataset Traceability (Product IDs, CRS &amp; Resolution)'}</h3>
        <table class="tbl">
          <thead><tr><th>${tr ? 'Katman' : 'Layer'}</th><th>${tr ? 'Veri Seti' : 'Dataset'}</th><th>${tr ? 'Ürün Kodu' : 'Product ID'}</th><th>CRS</th><th>${tr ? 'Ham / Uygulama Çözünürlüğü' : 'Native / App Resolution'}</th><th>${tr ? 'Dönem' : 'Epoch'}</th></tr></thead>
          <tbody>
            ${prov.map(r => `<tr><td><b>${esc(r.id)}</b></td><td>${esc(r.name || r.dataset)}</td><td><code>${esc(r.productCode)}</code></td><td>${esc(r.crs)}</td><td>${esc(r.nativeRes ? `${r.nativeRes} → ${r.shippedRes}` : r.resolution)}</td><td>${esc(r.epoch)}</td></tr>`).join('')}
          </tbody>
        </table>` : ''}
      <div class="modal-grid mt-sm">
        <div>
          <h3>${tr ? '5. Dünya Çift Kullanım: Deprem / Sel Tatbikat Senaryosu' : '5. Earth Dual-Use: Earthquake / Flood Drill Scenario'}</h3>
          <p>${tr
            ? '<b>⚠ SAHA DOĞRULAMASI ZORUNLUDUR:</b> Dünya modülü resmi AFAD veya KGM iç ağ verisiyle beslenmez; açık kaynak <b>USGS sismik kataloğu + Open-Meteo meteoroloji + OpenStreetMap / OSRM (53 ana koridor)</b> verileri üzerinde çalışan bir <b>deprem/sel tatbikat senaryosudur</b>. <b>Sahra Hastanesi Simülasyonu:</b> Eğim ≤ 3° (ISO 668) ve Eurocode 7 heyelan FS ≥ 1.5. <b>Personel Biyoenerjetiği (1.0g Pandolf):</b> 4.0 km/sa yürüyüşte 22 kg teçhizatla <code>432 W (~372 kcal/sa)</code>, su ihtiyacı <code>0.86 L/sa</code>.'
            : '<b>⚠ FIELD VERIFICATION MANDATORY:</b> The Earth module is an <b>earthquake/flood drill scenario</b> powered by open <b>USGS seismic + Open-Meteo weather + OpenStreetMap/OSRM</b> data (not a live official AFAD/KGM feed). <b>Field Hospital Siting:</b> Slope ≤ 3° and Eurocode 7 landslide FS ≥ 1.5. <b>Crew Bioenergetics (1.0g Pandolf):</b> <code>432 W (~372 kcal/h)</code>, hydration <code>0.86 L/h</code>.'}</p>
        </div>
        <div>
          <h3>${tr ? '6. Doğrulama &amp; Tek Çağrı: "Omurgayı Kendi Sahana Getir"' : '6. Validation &amp; Single CTA: "Bring the Backbone to Your Field"'}</h3>
          <p class="help">${tr
            ? '9 gerçek Mars iniş aracında 90. yüzdelik, 39 NASA HLS-2015 keşif bölgesinde 71. yüzdelik (p < 0.005) doğrulama. <b>Tek CTA — Omurgayı Kendi Sahana Getir:</b> Kurumsal tatbikat pilot daveti ve açık BYO-Layer API başvurusu (tüm çıktılarda saha doğrulaması zorunludur).'
            : 'Validated at the 90th pct across 9 Mars landers and 71st pct across 39 HLS-2015 zones (p < 0.005). <b>Single CTA — Bring the Backbone to Your Field:</b> Institutional drill pilot invitation & open BYO-Layer API onboarding (field verification mandatory).'}</p>
        </div>
      </div>`;
  }

  function triggerDownload(filename, mime, content) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadBriefJSON(payload) {
    triggerDownload('mars-mission-brief.json', 'application/json', JSON.stringify(payload, null, 2));
  }

  function downloadBriefGeoJSON(ctx) {
    triggerDownload('mars-mission-sites.geojson', 'application/geo+json', JSON.stringify(buildGeoJSON(ctx), null, 2));
  }

  function downloadBriefSARGeoJSON(ctx) {
    const geo = buildGeoJSON(ctx);
    const sarGeo = {
      type: 'FeatureCollection',
      metadata: {
        system: 'Martiap Earth Earthquake/Flood Drill Scenario Engine (1.0g WGS84)',
        provenance: 'USGS Earthquake Catalog + Open-Meteo Weather + OpenStreetMap/OSRM (Not an official live AFAD/KGM feed)',
        mandatory_notice: 'SAHA DOĞRULAMASI ZORUNLUDUR — FIELD VERIFICATION MANDATORY',
        cta: 'Omurgayı kendi sahana getir (Pilot Daveti + Açık API Başvurusu)',
        generated_at: new Date().toISOString(),
        guidelines: 'Slope <= 3° for field hospitals; Infinite-slope Landslide FS >= 1.5; Pandolf 1.0g 4.0 km/h hydration pace',
      },
      features: (geo.features || []).map((f) => {
        const p = { ...f.properties };
        if (p.feature_type === 'candidate_site') {
          p.afad_siting_role = 'Safe Assembly Zone / Field Hospital Candidate';
          p.flood_landslide_safety = (p.slope_p90_deg <= 3.0) ? 'OPTIMAL' : 'MONITOR';
        } else if (p.feature_type === 'astar_safe_route') {
          p.afad_corridor_role = 'Unmanned Ground Vehicle (İKA) Evacuation Route';
        }
        return { ...f, properties: p };
      }),
    };
    triggerDownload('afad-sar-mission.geojson', 'application/geo+json', JSON.stringify(sarGeo, null, 2));
  }

  function downloadBriefMAVLink(payload) {
    const cands = payload.top_candidates || [];
    const lines = ['QGC WPL 110'];
    const home = cands[0] || { lat_deg: 0, lon_deg: 0, elev_m: 0 };
    lines.push(`0\t1\t0\t16\t0.000000\t0.000000\t0.000000\t0.000000\t${Number(home.lat_deg).toFixed(8)}\t${Number(home.lon_deg).toFixed(8)}\t0.000000\t1`);
    cands.forEach((c, i) => {
      lines.push(`${i + 1}\t0\t3\t16\t0.000000\t0.000000\t0.000000\t0.000000\t${Number(c.lat_deg).toFixed(8)}\t${Number(c.lon_deg).toFixed(8)}\t2.000000\t1`);
    });
    triggerDownload('mars-mission-flightplan.waypoints', 'text/plain', lines.join('\n') + '\n');
  }

  global.MDE_BRIEF = { buildBriefPayload, buildGeoJSON, renderBriefHTML, downloadBriefJSON, downloadBriefGeoJSON, downloadBriefSARGeoJSON, downloadBriefMAVLink };
})(typeof module === 'object' && module.exports ? module.exports : globalThis);
