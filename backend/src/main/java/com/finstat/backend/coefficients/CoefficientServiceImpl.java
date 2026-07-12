package com.finstat.backend.coefficients;

import com.finstat.backend.coefficients.dto.*;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
class CoefficientServiceImpl implements CoefficientService {

    private final CoefficientDefinitionRepository definitionRepo;
    private final CoefficientScalarPeriodRepository scalarPeriodRepo;
    private final CoefficientTextPeriodRepository textPeriodRepo;
    private final CoefficientMapEntryRepository mapEntryRepo;
    private final CoefficientMapPeriodRepository mapPeriodRepo;

    // -------------------------------------------------------------------------
    // Definition CRUD
    // -------------------------------------------------------------------------

    @Override
    public List<CoefficientDefinitionDto> getByPackage(String packageCode) {
        return definitionRepo.findByPackageCode(packageCode).stream()
                .map(this::toDefinitionDto)
                .toList();
    }

    @Override
    @Transactional
    public CoefficientDefinitionDto create(CreateCoefficientRequest req) {
        CoefficientDefinition def = new CoefficientDefinition();
        def.setPackageCode(req.packageCode());
        def.setDisplayName(req.displayName());
        def.setCoeffType(req.coeffType());
        def.setMapKeyLabel(req.mapKeyLabel());
        def.setMapValueLabels(req.mapValueLabels());
        def.setDeleted(false);
        // id, internalKey, entryGroupId are set by @PrePersist
        CoefficientDefinition saved = definitionRepo.save(def);

        // Завжди створюємо початковий період "від початку" (0000-01), щоб користувачу
        // не доводилося додавати перший період вручну і вписувати 0000-01.
        // Значення за замовчуванням: 0 для числового, порожнє для текстового.
        if ("SCALAR".equals(req.coeffType())) {
            BigDecimal initial = req.initialValue() != null ? req.initialValue() : BigDecimal.ZERO;
            scalarPeriodRepo.save(buildScalarPeriod(saved.getId(), "0000-01", null, initial));
        }
        if ("TEXT".equals(req.coeffType())) {
            String initial = req.initialTextValue() != null ? req.initialTextValue() : "";
            textPeriodRepo.save(buildTextPeriod(saved.getId(), "0000-01", null, initial));
        }

        return toDefinitionDto(saved);
    }

    @Override
    @Transactional
    public CoefficientDefinitionDto updateMeta(UUID id, UpdateCoefficientMetaRequest req) {
        CoefficientDefinition def = findDefinitionOrThrow(id);
        def.setDisplayName(req.displayName());
        def.setMapKeyLabel(req.mapKeyLabel());
        def.setMapValueLabels(req.mapValueLabels());
        return toDefinitionDto(definitionRepo.save(def));
    }

    @Override
    @Transactional
    public void deactivate(UUID id, DeleteCoefficientRequest req) {
        CoefficientDefinition def = findDefinitionOrThrow(id);
        def.setDeleted(true);
        def.setDeletedFrom(req.deletedFrom());
        definitionRepo.save(def);
    }

    @Override
    @Transactional
    public void activate(UUID id) {
        CoefficientDefinition def = findDefinitionOrThrow(id);
        def.setDeleted(false);
        def.setDeletedFrom(null);
        definitionRepo.save(def);
    }

    @Override
    @Transactional
    public void hardDelete(UUID id) {
        CoefficientDefinition def = findDefinitionOrThrow(id);
        scalarPeriodRepo.deleteByCoefficientId(id);
        textPeriodRepo.deleteByCoefficientId(id);
        boolean shared = definitionRepo.existsByEntryGroupIdAndIdNot(def.getEntryGroupId(), id);
        if (!shared) {
            List<CoefficientMapEntry> entries = mapEntryRepo.findByEntryGroupId(def.getEntryGroupId());
            for (CoefficientMapEntry entry : entries) {
                mapPeriodRepo.deleteByEntryId(entry.getId());
            }
            mapEntryRepo.deleteByEntryGroupId(def.getEntryGroupId());
        }
        definitionRepo.deleteById(id);
    }

    // -------------------------------------------------------------------------
    // Scalar periods
    // -------------------------------------------------------------------------

    @Override
    public List<ScalarPeriodDto> getScalarPeriods(UUID coeffId) {
        return scalarPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId).stream()
                .map(p -> new ScalarPeriodDto(p.getId(), p.getValidFrom(), p.getValidTo(), p.getValue()))
                .toList();
    }

    @Override
    @Transactional
    public void changeScalarValue(UUID coeffId, PeriodChangeRequest req) {
        String newFrom = req.validFrom();
        String newTo = req.validTo();
        BigDecimal newValue = req.value();

        if (newTo == null) {
            // Open-ended: delete everything from newFrom onwards
            List<CoefficientScalarPeriod> toDelete = scalarPeriodRepo
                    .findByCoefficientIdAndValidFromGreaterThanEqual(coeffId, newFrom);
            scalarPeriodRepo.deleteAll(toDelete);
            // Trim left-crossing period
            scalarPeriodRepo.findLeftCrossing(coeffId, newFrom).stream().findFirst()
                    .ifPresent(p -> {
                        p.setValidTo(PeriodUtils.prevMonth(newFrom));
                        scalarPeriodRepo.save(p);
                    });
            scalarPeriodRepo.save(buildScalarPeriod(coeffId, newFrom, null, newValue));
        } else {
            // Bounded: aggressive insert
            // Check for spanning period (starts before newFrom AND ends after newTo or null)
            Optional<CoefficientScalarPeriod> spanning = scalarPeriodRepo.findLeftCrossing(coeffId, newFrom)
                    .stream().findFirst()
                    .filter(p -> p.getValidTo() == null || PeriodUtils.comparePeriods(p.getValidTo(), newTo) > 0);

            spanning.ifPresent(p -> {
                BigDecimal oldVal = p.getValue();
                String oldTo = p.getValidTo();
                p.setValidTo(PeriodUtils.prevMonth(newFrom));
                scalarPeriodRepo.save(p);
                scalarPeriodRepo.save(buildScalarPeriod(coeffId, PeriodUtils.nextMonth(newTo), oldTo, oldVal));
            });

            if (spanning.isEmpty()) {
                scalarPeriodRepo.findLeftCrossing(coeffId, newFrom).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidTo(PeriodUtils.prevMonth(newFrom));
                            scalarPeriodRepo.save(p);
                        });
                scalarPeriodRepo.findRightCrossing(coeffId, newFrom, newTo).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidFrom(PeriodUtils.nextMonth(newTo));
                            scalarPeriodRepo.save(p);
                        });
            }

            scalarPeriodRepo.deleteAll(scalarPeriodRepo.findInsideRange(coeffId, newFrom, newTo));
            scalarPeriodRepo.save(buildScalarPeriod(coeffId, newFrom, newTo, newValue));
        }
        mergeAdjacentScalarPeriods(coeffId);
        validateScalarContinuity(coeffId);
    }

    @Override
    @Transactional
    public void editPeriodBoundary(UUID periodId, EditPeriodBoundaryRequest req) {
        CoefficientScalarPeriod period = scalarPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Period not found: " + periodId));
        String newValidFrom = req.newValidFrom();
        UUID coeffId = period.getCoefficientId();

        // Find previous period (one ending just before current period starts)
        List<CoefficientScalarPeriod> all = scalarPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        CoefficientScalarPeriod prev = null;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).getId().equals(periodId) && i > 0) {
                prev = all.get(i - 1);
                break;
            }
        }

        period.setValidFrom(newValidFrom);
        scalarPeriodRepo.save(period);

        if (prev != null) {
            prev.setValidTo(PeriodUtils.prevMonth(newValidFrom));
            scalarPeriodRepo.save(prev);
        }

        mergeAdjacentScalarPeriods(coeffId);
        validateScalarContinuity(coeffId);
    }

    @Override
    @Transactional
    public void editPeriodValue(UUID periodId, EditPeriodValueRequest req) {
        CoefficientScalarPeriod period = scalarPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Period not found: " + periodId));
        period.setValue(req.newValue());
        scalarPeriodRepo.save(period);
        mergeAdjacentScalarPeriods(period.getCoefficientId());
    }

    // -------------------------------------------------------------------------
    // Text periods
    // -------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public List<TextPeriodDto> getTextPeriods(UUID coeffId) {
        return textPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId).stream()
                .map(p -> new TextPeriodDto(p.getId(), p.getValidFrom(), p.getValidTo(), p.getValue()))
                .toList();
    }

    @Override
    @Transactional
    public void changeTextValue(UUID coeffId, TextPeriodChangeRequest req) {
        String newFrom = req.validFrom();
        String newTo = req.validTo();
        String newValue = req.value();

        if (newTo == null) {
            List<CoefficientTextPeriod> toDelete = textPeriodRepo
                    .findByCoefficientIdAndValidFromGreaterThanEqual(coeffId, newFrom);
            textPeriodRepo.deleteAll(toDelete);
            textPeriodRepo.findLeftCrossing(coeffId, newFrom).stream().findFirst()
                    .ifPresent(p -> {
                        p.setValidTo(PeriodUtils.prevMonth(newFrom));
                        textPeriodRepo.save(p);
                    });
            textPeriodRepo.save(buildTextPeriod(coeffId, newFrom, null, newValue));
        } else {
            Optional<CoefficientTextPeriod> spanning = textPeriodRepo.findLeftCrossing(coeffId, newFrom)
                    .stream().findFirst()
                    .filter(p -> p.getValidTo() == null || PeriodUtils.comparePeriods(p.getValidTo(), newTo) > 0);

            spanning.ifPresent(p -> {
                String oldVal = p.getValue();
                String oldTo = p.getValidTo();
                p.setValidTo(PeriodUtils.prevMonth(newFrom));
                textPeriodRepo.save(p);
                textPeriodRepo.save(buildTextPeriod(coeffId, PeriodUtils.nextMonth(newTo), oldTo, oldVal));
            });

            if (spanning.isEmpty()) {
                textPeriodRepo.findLeftCrossing(coeffId, newFrom).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidTo(PeriodUtils.prevMonth(newFrom));
                            textPeriodRepo.save(p);
                        });
                textPeriodRepo.findRightCrossing(coeffId, newFrom, newTo).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidFrom(PeriodUtils.nextMonth(newTo));
                            textPeriodRepo.save(p);
                        });
            }

            textPeriodRepo.deleteAll(textPeriodRepo.findInsideRange(coeffId, newFrom, newTo));
            textPeriodRepo.save(buildTextPeriod(coeffId, newFrom, newTo, newValue));
        }
        mergeAdjacentTextPeriods(coeffId);
        validateTextContinuity(coeffId);
    }

    @Override
    @Transactional
    public void editTextPeriodBoundary(UUID periodId, EditPeriodBoundaryRequest req) {
        CoefficientTextPeriod period = textPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Text period not found: " + periodId));
        String newValidFrom = req.newValidFrom();
        UUID coeffId = period.getCoefficientId();

        List<CoefficientTextPeriod> all = textPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        CoefficientTextPeriod prev = null;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).getId().equals(periodId) && i > 0) {
                prev = all.get(i - 1);
                break;
            }
        }

        period.setValidFrom(newValidFrom);
        textPeriodRepo.save(period);

        if (prev != null) {
            prev.setValidTo(PeriodUtils.prevMonth(newValidFrom));
            textPeriodRepo.save(prev);
        }

        mergeAdjacentTextPeriods(coeffId);
        validateTextContinuity(coeffId);
    }

    @Override
    @Transactional
    public void editTextPeriodValue(UUID periodId, EditTextPeriodValueRequest req) {
        CoefficientTextPeriod period = textPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Text period not found: " + periodId));
        period.setValue(req.newValue());
        textPeriodRepo.save(period);
        mergeAdjacentTextPeriods(period.getCoefficientId());
    }

    // -------------------------------------------------------------------------
    // Map/List entries
    // -------------------------------------------------------------------------

    @Override
    public List<MapEntryDto> getMapEntries(UUID coeffId) {
        CoefficientDefinition def = findDefinitionOrThrow(coeffId);
        List<CoefficientMapEntry> entries = mapEntryRepo.findByEntryGroupId(def.getEntryGroupId());
        return entries.stream()
                .map(entry -> {
                    List<MapPeriodDto> periods = mapPeriodRepo.findByEntryIdOrderByValidFrom(entry.getId())
                            .stream()
                            .map(p -> new MapPeriodDto(p.getId(), p.getValidFrom(), p.getValidTo(), p.getValues()))
                            .toList();
                    return new MapEntryDto(entry.getId(), entry.getMapKey(), entry.isDeleted(), entry.getDeletedFrom(), periods);
                })
                .toList();
    }

    @Override
    @Transactional
    public void deleteMapEntry(UUID coeffId, UUID entryId) {
        CoefficientDefinition def = findDefinitionOrThrow(coeffId);
        CoefficientMapEntry entry = mapEntryRepo.findById(entryId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Map entry not found: " + entryId));
        if (!entry.getEntryGroupId().equals(def.getEntryGroupId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Entry does not belong to this coefficient");
        }
        mapPeriodRepo.deleteByEntryId(entryId);
        mapEntryRepo.deleteById(entryId);
    }

    @Override
    @Transactional
    public void deleteMapPeriod(UUID coeffId, UUID entryId, UUID periodId) {
        CoefficientDefinition def = findDefinitionOrThrow(coeffId);
        CoefficientMapEntry entry = mapEntryRepo.findById(entryId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Map entry not found: " + entryId));
        if (!entry.getEntryGroupId().equals(def.getEntryGroupId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Entry does not belong to this coefficient");
        }
        if (!mapPeriodRepo.existsById(periodId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Period not found: " + periodId);
        }
        mapPeriodRepo.deleteById(periodId);
    }

    @Override
    @Transactional
    public void editMapPeriodBoundary(UUID entryId, UUID periodId, EditPeriodBoundaryRequest req) {
        CoefficientMapPeriod period = mapPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Period not found: " + periodId));
        String newValidFrom = req.newValidFrom();

        List<CoefficientMapPeriod> all = mapPeriodRepo.findByEntryIdOrderByValidFrom(entryId);
        CoefficientMapPeriod prev = null;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).getId().equals(periodId) && i > 0) {
                prev = all.get(i - 1);
                break;
            }
        }

        period.setValidFrom(newValidFrom);
        mapPeriodRepo.save(period);

        if (prev != null) {
            prev.setValidTo(PeriodUtils.prevMonth(newValidFrom));
            mapPeriodRepo.save(prev);
        }
    }

    @Override
    @Transactional
    public void editMapPeriodValues(UUID periodId, EditMapPeriodValuesRequest req) {
        CoefficientMapPeriod period = mapPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Period not found: " + periodId));
        period.setValues(req.values());
        mapPeriodRepo.save(period);
    }

    @Override
    public MapPasteDiffResponse previewPaste(UUID coeffId, MapPasteRequest req) {
        CoefficientDefinition def = findDefinitionOrThrow(coeffId);
        List<String[]> parsedRows = parseTsv(req.tsvData());
        if (parsedRows.isEmpty()) {
            return new MapPasteDiffResponse(0, 0, 0, List.of(), List.of());
        }

        String[] headers = parsedRows.get(0);
        String[] valueHeaders = Arrays.copyOfRange(headers, 1, headers.length);

        // Build current state map: mapKey -> current active values at appliedFrom
        Map<String, Map<String, BigDecimal>> currentState = buildCurrentMapState(def.getEntryGroupId(), req.appliedFrom());

        List<String> newKeys = new ArrayList<>();
        List<MapPasteDiffResponse.MapPasteChangedEntry> changedEntries = new ArrayList<>();
        Set<String> pastedKeys = new LinkedHashSet<>();

        for (int i = 1; i < parsedRows.size(); i++) {
            String[] row = parsedRows.get(i);
            if (row.length == 0 || (row.length == 1 && row[0].isBlank())) continue;
            String mapKey = row[0].trim();
            if (mapKey.isBlank()) continue;
            pastedKeys.add(mapKey);

            Map<String, BigDecimal> newValues = new LinkedHashMap<>();
            for (int j = 1; j < row.length && j <= valueHeaders.length; j++) {
                String valStr = row[j].trim();
                if (!valStr.isBlank()) {
                    try {
                        newValues.put(valueHeaders[j - 1], new BigDecimal(valStr.replace(",", ".")));
                    } catch (NumberFormatException e) {
                        log.warn("Cannot parse value '{}' for key '{}' column '{}'", valStr, mapKey, valueHeaders[j - 1]);
                    }
                }
            }

            if (!currentState.containsKey(mapKey)) {
                newKeys.add(mapKey);
            } else {
                Map<String, BigDecimal> oldValues = currentState.get(mapKey);
                if (!mapsEqual(oldValues, newValues)) {
                    changedEntries.add(new MapPasteDiffResponse.MapPasteChangedEntry(mapKey, oldValues, newValues));
                }
            }
        }

        int deactivatedCount = 0;
        if (req.deactivateMissing()) {
            deactivatedCount = (int) currentState.keySet().stream()
                    .filter(k -> !pastedKeys.contains(k))
                    .count();
        }

        return new MapPasteDiffResponse(newKeys.size(), changedEntries.size(), deactivatedCount, newKeys, changedEntries);
    }

    @Override
    @Transactional
    public void applyPaste(UUID coeffId, MapPasteApplyRequest req) {
        CoefficientDefinition def = findDefinitionOrThrow(coeffId);
        List<String[]> parsedRows = parseTsv(req.tsvData());
        if (parsedRows.isEmpty()) return;

        String[] headers = parsedRows.get(0);
        String[] valueHeaders = Arrays.copyOfRange(headers, 1, headers.length);
        String appliedFrom = req.appliedFrom();
        Set<String> pastedKeys = new LinkedHashSet<>();

        for (int i = 1; i < parsedRows.size(); i++) {
            String[] row = parsedRows.get(i);
            if (row.length == 0 || (row.length == 1 && row[0].isBlank())) continue;
            String mapKey = row[0].trim();
            if (mapKey.isBlank()) continue;
            pastedKeys.add(mapKey);

            Map<String, BigDecimal> newValues = new LinkedHashMap<>();
            for (int j = 1; j < row.length && j <= valueHeaders.length; j++) {
                String valStr = row[j].trim();
                if (!valStr.isBlank()) {
                    try {
                        newValues.put(valueHeaders[j - 1], new BigDecimal(valStr.replace(",", ".")));
                    } catch (NumberFormatException e) {
                        log.warn("Cannot parse value '{}' for key '{}' column '{}'", valStr, mapKey, valueHeaders[j - 1]);
                    }
                }
            }

            // Find or create entry
            CoefficientMapEntry entry = mapEntryRepo
                    .findByEntryGroupIdAndMapKey(def.getEntryGroupId(), mapKey)
                    .orElseGet(() -> {
                        CoefficientMapEntry e = new CoefficientMapEntry();
                        e.setEntryGroupId(def.getEntryGroupId());
                        e.setMapKey(mapKey);
                        e.setDeleted(false);
                        return mapEntryRepo.save(e);
                    });

            // Apply open-ended period change from appliedFrom
            changeMapValue(entry.getId(), appliedFrom, null, newValues);
        }

        if (req.deactivateMissing()) {
            List<CoefficientMapEntry> allEntries = mapEntryRepo.findByEntryGroupId(def.getEntryGroupId());
            for (CoefficientMapEntry entry : allEntries) {
                if (!entry.isDeleted() && !pastedKeys.contains(entry.getMapKey())) {
                    changeMapValue(entry.getId(), appliedFrom, null, Map.of("_active", BigDecimal.ZERO));
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Sharing
    // -------------------------------------------------------------------------

    @Override
    @Transactional
    public CoefficientDefinitionDto shareToPackage(UUID coeffId, ShareCoefficientRequest req) {
        CoefficientDefinition source = findDefinitionOrThrow(coeffId);

        // Check if already shared to this package
        Optional<CoefficientDefinition> existing = definitionRepo
                .findByPackageCodeAndInternalKey(req.targetPackageCode(), source.getInternalKey());
        if (existing.isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Coefficient '" + source.getInternalKey()
                    + "' already exists in package '" + req.targetPackageCode() + "'");
        }

        CoefficientDefinition shared = new CoefficientDefinition();
        shared.setPackageCode(req.targetPackageCode());
        shared.setDisplayName(source.getDisplayName());
        shared.setCoeffType(source.getCoeffType());
        shared.setMapKeyLabel(source.getMapKeyLabel());
        shared.setMapValueLabels(source.getMapValueLabels());
        shared.setDeleted(false);
        shared.setEntryGroupId(source.getEntryGroupId()); // explicitly set → @PrePersist won't overwrite
        return toDefinitionDto(definitionRepo.save(shared));
    }

    // -------------------------------------------------------------------------
    // FormulaEngine lookups
    // -------------------------------------------------------------------------

    @Override
    public BigDecimal getScalarValue(String packageCode, String internalKey, String targetPeriod) {
        CoefficientDefinition def = definitionRepo.findByPackageCodeAndInternalKey(packageCode, internalKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Coefficient not found: packageCode=" + packageCode + ", internalKey=" + internalKey));

        if (def.isDeleted() && def.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(def.getDeletedFrom(), targetPeriod) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coefficient '" + internalKey
                    + "' in package '" + packageCode + "' was deleted from " + def.getDeletedFrom());
        }

        CoefficientScalarPeriod period = scalarPeriodRepo.findActiveAt(def.getId(), targetPeriod)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No scalar period active at " + targetPeriod + " for coefficient: " + internalKey));
        return period.getValue();
    }

    @Override
    public BigDecimal getMapValue(String packageCode, String internalKey, String mapKey, String valueField, String targetPeriod) {
        CoefficientDefinition def = definitionRepo.findByPackageCodeAndInternalKey(packageCode, internalKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Coefficient not found: packageCode=" + packageCode + ", internalKey=" + internalKey));

        if (def.isDeleted() && def.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(def.getDeletedFrom(), targetPeriod) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coefficient '" + internalKey
                    + "' in package '" + packageCode + "' was deleted from " + def.getDeletedFrom());
        }

        CoefficientMapEntry entry = mapEntryRepo
                .findByEntryGroupIdAndMapKey(def.getEntryGroupId(), mapKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Map entry not found: key=" + mapKey + " in coefficient=" + internalKey));

        CoefficientMapPeriod period = mapPeriodRepo.findActiveAt(entry.getId(), targetPeriod)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No map period active at " + targetPeriod + " for key=" + mapKey));

        BigDecimal val = period.getValues().get(valueField);
        if (val == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Value field '" + valueField
                    + "' not found for key=" + mapKey + " at period " + targetPeriod);
        }
        return val;
    }

    @Override
    public boolean isInList(String packageCode, String internalKey, String mapKey, String targetPeriod) {
        CoefficientDefinition def = definitionRepo.findByPackageCodeAndInternalKey(packageCode, internalKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Coefficient not found: packageCode=" + packageCode + ", internalKey=" + internalKey));

        if (def.isDeleted() && def.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(def.getDeletedFrom(), targetPeriod) <= 0) {
            return false;
        }

        Optional<CoefficientMapEntry> entryOpt = mapEntryRepo
                .findByEntryGroupIdAndMapKey(def.getEntryGroupId(), mapKey);
        if (entryOpt.isEmpty()) return false;

        CoefficientMapEntry entry = entryOpt.get();
        if (entry.isDeleted() && entry.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(entry.getDeletedFrom(), targetPeriod) <= 0) {
            return false;
        }

        return mapPeriodRepo.findActiveAt(entry.getId(), targetPeriod)
                .map(p -> {
                    BigDecimal active = p.getValues().get("_active");
                    return active == null || active.compareTo(BigDecimal.ZERO) != 0;
                })
                .orElse(false);
    }

    @Override
    @Transactional(readOnly = true)
    public String getTextValue(String packageCode, String internalKey, String targetPeriod) {
        CoefficientDefinition def = definitionRepo.findByPackageCodeAndInternalKey(packageCode, internalKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Coefficient not found: packageCode=" + packageCode + ", internalKey=" + internalKey));

        if (def.isDeleted() && def.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(def.getDeletedFrom(), targetPeriod) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coefficient '" + internalKey
                    + "' in package '" + packageCode + "' was deleted from " + def.getDeletedFrom());
        }

        CoefficientTextPeriod period = textPeriodRepo.findActiveAt(def.getId(), targetPeriod)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No text period active at " + targetPeriod + " for coefficient: " + internalKey));
        return period.getValue();
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> getActiveMapKeys(String packageCode, String internalKey, String targetPeriod) {
        CoefficientDefinition def = definitionRepo.findByPackageCodeAndInternalKey(packageCode, internalKey)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Coefficient not found: packageCode=" + packageCode + ", internalKey=" + internalKey));

        if (def.isDeleted() && def.getDeletedFrom() != null
                && PeriodUtils.comparePeriods(def.getDeletedFrom(), targetPeriod) <= 0) {
            return List.of();
        }

        return mapEntryRepo.findByEntryGroupId(def.getEntryGroupId()).stream()
                .filter(e -> !e.isDeleted() || e.getDeletedFrom() == null
                        || PeriodUtils.comparePeriods(e.getDeletedFrom(), targetPeriod) > 0)
                .map(CoefficientMapEntry::getMapKey)
                .toList();
    }

    // -------------------------------------------------------------------------
    // Private: scalar period helpers
    // -------------------------------------------------------------------------

    private CoefficientScalarPeriod buildScalarPeriod(UUID coeffId, String validFrom, String validTo, BigDecimal value) {
        CoefficientScalarPeriod p = new CoefficientScalarPeriod();
        p.setCoefficientId(coeffId);
        p.setValidFrom(validFrom);
        p.setValidTo(validTo);
        p.setValue(value);
        return p;
    }

    private void mergeAdjacentScalarPeriods(UUID coeffId) {
        List<CoefficientScalarPeriod> all = scalarPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        boolean merged = true;
        while (merged) {
            merged = false;
            all = scalarPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
            for (int i = 0; i < all.size() - 1; i++) {
                CoefficientScalarPeriod cur = all.get(i);
                CoefficientScalarPeriod next = all.get(i + 1);
                if (cur.getValue().compareTo(next.getValue()) == 0
                        && cur.getValidTo() != null
                        && PeriodUtils.nextMonth(cur.getValidTo()).equals(next.getValidFrom())) {
                    cur.setValidTo(next.getValidTo());
                    scalarPeriodRepo.save(cur);
                    scalarPeriodRepo.delete(next);
                    merged = true;
                    break;
                }
            }
        }
    }

    private void validateScalarContinuity(UUID coeffId) {
        List<CoefficientScalarPeriod> all = scalarPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        if (all.isEmpty()) return;

        if (!"0000-01".equals(all.get(0).getValidFrom())) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Scalar continuity violation: first period must start at 0000-01, but starts at "
                    + all.get(0).getValidFrom() + " for coefficientId=" + coeffId);
        }
        if (all.get(all.size() - 1).getValidTo() != null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Scalar continuity violation: last period must be open-ended (validTo=null), "
                    + "but validTo=" + all.get(all.size() - 1).getValidTo() + " for coefficientId=" + coeffId);
        }
        for (int i = 0; i < all.size() - 1; i++) {
            CoefficientScalarPeriod cur = all.get(i);
            CoefficientScalarPeriod next = all.get(i + 1);
            if (cur.getValidTo() == null) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "Scalar continuity violation: non-last period has null validTo at index "
                        + i + " for coefficientId=" + coeffId);
            }
            if (!PeriodUtils.nextMonth(cur.getValidTo()).equals(next.getValidFrom())) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "Scalar continuity violation: gap between periods: "
                        + cur.getValidTo() + " and " + next.getValidFrom() + " for coefficientId=" + coeffId);
            }
        }
    }

    // -------------------------------------------------------------------------
    // Private: text period helpers
    // -------------------------------------------------------------------------

    private CoefficientTextPeriod buildTextPeriod(UUID coeffId, String validFrom, String validTo, String value) {
        CoefficientTextPeriod p = new CoefficientTextPeriod();
        p.setCoefficientId(coeffId);
        p.setValidFrom(validFrom);
        p.setValidTo(validTo);
        p.setValue(value);
        return p;
    }

    private void mergeAdjacentTextPeriods(UUID coeffId) {
        List<CoefficientTextPeriod> all = textPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        boolean merged = true;
        while (merged) {
            merged = false;
            all = textPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
            for (int i = 0; i < all.size() - 1; i++) {
                CoefficientTextPeriod cur = all.get(i);
                CoefficientTextPeriod next = all.get(i + 1);
                if (cur.getValue().equals(next.getValue())
                        && cur.getValidTo() != null
                        && PeriodUtils.nextMonth(cur.getValidTo()).equals(next.getValidFrom())) {
                    cur.setValidTo(next.getValidTo());
                    textPeriodRepo.save(cur);
                    textPeriodRepo.delete(next);
                    merged = true;
                    break;
                }
            }
        }
    }

    private void validateTextContinuity(UUID coeffId) {
        List<CoefficientTextPeriod> all = textPeriodRepo.findByCoefficientIdOrderByValidFrom(coeffId);
        if (all.isEmpty()) return;

        if (!"0000-01".equals(all.get(0).getValidFrom())) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Text continuity violation: first period must start at 0000-01 for coefficientId=" + coeffId);
        }
        if (all.get(all.size() - 1).getValidTo() != null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Text continuity violation: last period must be open-ended for coefficientId=" + coeffId);
        }
        for (int i = 0; i < all.size() - 1; i++) {
            CoefficientTextPeriod cur = all.get(i);
            CoefficientTextPeriod next = all.get(i + 1);
            if (cur.getValidTo() == null) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "Text continuity violation: non-last period has null validTo at index " + i + " for coefficientId=" + coeffId);
            }
            if (!PeriodUtils.nextMonth(cur.getValidTo()).equals(next.getValidFrom())) {
                throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                        "Text continuity violation: gap between " + cur.getValidTo() + " and " + next.getValidFrom() + " for coefficientId=" + coeffId);
            }
        }
    }

    // -------------------------------------------------------------------------
    // Private: map period helpers
    // -------------------------------------------------------------------------

    private void changeMapValue(UUID entryId, String newFrom, String newTo, Map<String, BigDecimal> newValues) {
        if (newTo == null) {
            // Open-ended: delete everything from newFrom onwards
            List<CoefficientMapPeriod> toDelete = mapPeriodRepo
                    .findByEntryIdAndValidFromGreaterThanEqual(entryId, newFrom);
            mapPeriodRepo.deleteAll(toDelete);
            // Trim left-crossing period
            mapPeriodRepo.findLeftCrossing(entryId, newFrom).stream().findFirst()
                    .ifPresent(p -> {
                        p.setValidTo(PeriodUtils.prevMonth(newFrom));
                        mapPeriodRepo.save(p);
                    });
            mapPeriodRepo.save(buildMapPeriod(entryId, newFrom, null, newValues));
        } else {
            // Bounded: aggressive insert
            Optional<CoefficientMapPeriod> spanning = mapPeriodRepo.findLeftCrossing(entryId, newFrom)
                    .stream().findFirst()
                    .filter(p -> p.getValidTo() == null || PeriodUtils.comparePeriods(p.getValidTo(), newTo) > 0);

            spanning.ifPresent(p -> {
                Map<String, BigDecimal> oldVals = p.getValues();
                String oldTo = p.getValidTo();
                p.setValidTo(PeriodUtils.prevMonth(newFrom));
                mapPeriodRepo.save(p);
                mapPeriodRepo.save(buildMapPeriod(entryId, PeriodUtils.nextMonth(newTo), oldTo, oldVals));
            });

            if (spanning.isEmpty()) {
                mapPeriodRepo.findLeftCrossing(entryId, newFrom).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidTo(PeriodUtils.prevMonth(newFrom));
                            mapPeriodRepo.save(p);
                        });
                mapPeriodRepo.findRightCrossing(entryId, newFrom, newTo).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidFrom(PeriodUtils.nextMonth(newTo));
                            mapPeriodRepo.save(p);
                        });
            }

            mapPeriodRepo.deleteAll(mapPeriodRepo.findInsideRange(entryId, newFrom, newTo));
            mapPeriodRepo.save(buildMapPeriod(entryId, newFrom, newTo, newValues));
        }
        mergeAdjacentMapPeriods(entryId);
    }

    private CoefficientMapPeriod buildMapPeriod(UUID entryId, String validFrom, String validTo, Map<String, BigDecimal> values) {
        CoefficientMapPeriod p = new CoefficientMapPeriod();
        p.setEntryId(entryId);
        p.setValidFrom(validFrom);
        p.setValidTo(validTo);
        p.setValues(new LinkedHashMap<>(values));
        return p;
    }

    private void mergeAdjacentMapPeriods(UUID entryId) {
        boolean merged = true;
        while (merged) {
            merged = false;
            List<CoefficientMapPeriod> all = mapPeriodRepo.findByEntryIdOrderByValidFrom(entryId);
            for (int i = 0; i < all.size() - 1; i++) {
                CoefficientMapPeriod cur = all.get(i);
                CoefficientMapPeriod next = all.get(i + 1);
                if (mapsEqual(cur.getValues(), next.getValues())
                        && cur.getValidTo() != null
                        && PeriodUtils.nextMonth(cur.getValidTo()).equals(next.getValidFrom())) {
                    cur.setValidTo(next.getValidTo());
                    mapPeriodRepo.save(cur);
                    mapPeriodRepo.delete(next);
                    merged = true;
                    break;
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Private: TSV parsing
    // -------------------------------------------------------------------------

    private List<String[]> parseTsv(String tsvData) {
        if (tsvData == null || tsvData.isBlank()) return List.of();
        return Arrays.stream(tsvData.split("\n"))
                .map(line -> line.split("\t", -1))
                .collect(Collectors.toList());
    }

    private Map<String, Map<String, BigDecimal>> buildCurrentMapState(UUID entryGroupId, String atPeriod) {
        List<CoefficientMapEntry> entries = mapEntryRepo.findByEntryGroupId(entryGroupId);
        Map<String, Map<String, BigDecimal>> result = new LinkedHashMap<>();
        for (CoefficientMapEntry entry : entries) {
            mapPeriodRepo.findActiveAt(entry.getId(), atPeriod).ifPresent(p ->
                    result.put(entry.getMapKey(), p.getValues())
            );
        }
        return result;
    }

    // -------------------------------------------------------------------------
    // Private: DTO mapping helpers
    // -------------------------------------------------------------------------

    private CoefficientDefinitionDto toDefinitionDto(CoefficientDefinition def) {
        List<String> sharedWithPackages = definitionRepo.findByEntryGroupId(def.getEntryGroupId()).stream()
                .filter(d -> !d.getId().equals(def.getId()))
                .map(CoefficientDefinition::getPackageCode)
                .toList();
        return new CoefficientDefinitionDto(
                def.getId(),
                def.getPackageCode(),
                def.getInternalKey(),
                def.getDisplayName(),
                def.getCoeffType(),
                def.getMapKeyLabel(),
                def.getMapValueLabels(),
                def.isDeleted(),
                def.getDeletedFrom(),
                def.getEntryGroupId(),
                sharedWithPackages
        );
    }

    private CoefficientDefinition findDefinitionOrThrow(UUID id) {
        return definitionRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Coefficient not found: " + id));
    }

    private boolean mapsEqual(Map<String, BigDecimal> a, Map<String, BigDecimal> b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        if (a.size() != b.size()) return false;
        for (Map.Entry<String, BigDecimal> entry : a.entrySet()) {
            Object bRaw = b.get(entry.getKey());
            Object aRaw = entry.getValue();
            if (aRaw == null || bRaw == null) return false;
            try {
                if (new BigDecimal(aRaw.toString()).compareTo(new BigDecimal(bRaw.toString())) != 0) return false;
            } catch (NumberFormatException e) {
                if (!aRaw.toString().equals(bRaw.toString())) return false;
            }
        }
        return true;
    }
}
