package com.finstat.backend.hr;

import com.finstat.backend.hr.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
class HrServiceImpl implements HrService {

    /** Норми професії діють "від початку часів", щоб будь-який місяць резолвився. */
    private static final String BEGINNING = "0000-01";

    /** Достатня точність для проміжних ділень (Excel рахує у double). */
    private static final MathContext MC = new MathContext(20, RoundingMode.HALF_UP);

    /** Масштаб для значень, що віддаються клієнту. */
    private static final int OUT_SCALE = 6;

    private static final BigDecimal TWO = new BigDecimal("2");

    private static final List<BigDecimal> ALLOWED_RATES = List.of(
            new BigDecimal("0.25"), new BigDecimal("0.5"), new BigDecimal("0.75"),
            new BigDecimal("1.0"), new BigDecimal("1.25"), new BigDecimal("1.5"));

    private final DepartmentRepository departmentRepo;
    private final DoctorRepository doctorRepo;
    private final DoctorDepartmentPeriodRepository deptPeriodRepo;
    private final DepartmentHeadPeriodRepository headPeriodRepo;
    private final ProfessionRepository professionRepo;
    private final ProfessionNormPeriodRepository normPeriodRepo;
    private final DoctorProfessionPeriodRepository docProfRepo;
    private final DoctorAbsenceRepository absenceRepo;

    // =========================================================================
    // Відділення
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<DepartmentDto> getDepartments() {
        return departmentRepo.findAllByOrderByDisplayOrder().stream()
                .map(d -> new DepartmentDto(d.getId(), d.getName(), d.getDisplayOrder()))
                .toList();
    }

    @Override
    @Transactional
    public DepartmentDto createDepartment(CreateDepartmentRequest req) {
        String name = requireName(req.name());
        if (departmentRepo.existsByName(name)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Відділення з такою назвою вже існує");
        }
        Department d = new Department();
        d.setName(name);
        d.setDisplayOrder(departmentRepo.findMaxDisplayOrder() + 1);
        Department saved = departmentRepo.save(d);
        return new DepartmentDto(saved.getId(), saved.getName(), saved.getDisplayOrder());
    }

    @Override
    @Transactional
    public void renameDepartment(UUID id, RenameDepartmentRequest req) {
        Department d = findDepartmentOrThrow(id);
        String name = requireName(req.name());
        if (departmentRepo.existsByNameAndIdNot(name, id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Відділення з такою назвою вже існує");
        }
        d.setName(name);
        departmentRepo.save(d);
    }

    @Override
    @Transactional
    public void deleteDepartment(UUID id) {
        if (!departmentRepo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Відділення не знайдено");
        }
        if (deptPeriodRepo.existsByDepartmentId(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Не можна видалити відділення, у якому є лікарі. Спершу переведіть їх.");
        }
        headPeriodRepo.deleteByDepartmentId(id);
        departmentRepo.deleteById(id);
    }

    @Override
    @Transactional
    public void reorderDepartments(ReorderRequest req) {
        List<Department> all = departmentRepo.findAll();
        Map<UUID, Department> byId = all.stream().collect(Collectors.toMap(Department::getId, x -> x));
        for (ReorderRequest.OrderItem item : req.items()) {
            Department d = byId.get(item.id());
            if (d != null) d.setDisplayOrder(item.newOrder());
        }
        departmentRepo.saveAll(all);
    }

    @Override
    @Transactional
    public void setDepartmentHead(UUID departmentId, SetHeadRequest req) {
        findDepartmentOrThrow(departmentId);
        String from = req.fromMonth();
        requireValidMonth(from);

        if (req.doctorId() != null) {
            findDoctorOrThrow(req.doctorId());
            UUID actualDept = deptPeriodRepo.findActiveAt(req.doctorId(), from)
                    .map(DoctorDepartmentPeriod::getDepartmentId)
                    .orElse(null);
            if (!departmentId.equals(actualDept)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Лікар не належить до цього відділення у місяці " + from);
            }
        }

        // Open-ended зміна: прибрати все від from і надалі, обрізати лівий період.
        headPeriodRepo.deleteAll(headPeriodRepo.findByDepartmentIdAndValidFromGreaterThanEqual(departmentId, from));
        headPeriodRepo.findLeftCrossing(departmentId, from).stream().findFirst().ifPresent(p -> {
            p.setValidTo(PeriodUtils.prevMonth(from));
            headPeriodRepo.save(p);
        });

        if (req.doctorId() != null) {
            DepartmentHeadPeriod np = new DepartmentHeadPeriod();
            np.setDepartmentId(departmentId);
            np.setValidFrom(from);
            np.setValidTo(null);
            np.setDoctorId(req.doctorId());
            headPeriodRepo.save(np);
            mergeAdjacentHeadPeriods(departmentId);
        }
    }

    // =========================================================================
    // Лікарі
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public DoctorsBoardDto getBoard(String month) {
        requireValidMonth(month);
        List<Department> departments = departmentRepo.findAllByOrderByDisplayOrder();
        List<Doctor> doctors = doctorRepo.findAllByOrderByOrderInDept();

        Map<UUID, UUID> activeDept = deptPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(DoctorDepartmentPeriod::getDoctorId,
                        DoctorDepartmentPeriod::getDepartmentId, (a, b) -> a));

        Map<UUID, UUID> activeHead = headPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(DepartmentHeadPeriod::getDepartmentId,
                        DepartmentHeadPeriod::getDoctorId, (a, b) -> a));

        Map<UUID, String> professionNames = professionRepo.findAll().stream()
                .collect(Collectors.toMap(Profession::getId, Profession::getName));

        Map<UUID, List<DoctorProfessionBriefDto>> profsByDoctor = new HashMap<>();
        for (DoctorProfessionPeriod p : docProfRepo.findAllActiveAt(month)) {
            profsByDoctor.computeIfAbsent(p.getDoctorId(), k -> new ArrayList<>())
                    .add(new DoctorProfessionBriefDto(
                            professionNames.getOrDefault(p.getProfessionId(), "—"), p.getRate()));
        }
        profsByDoctor.values().forEach(list ->
                list.sort(Comparator.comparing(DoctorProfessionBriefDto::professionName)));

        Map<UUID, List<DoctorDto>> byDept = new HashMap<>();
        List<DoctorDto> unassigned = new ArrayList<>();
        for (Doctor doc : doctors) {
            UUID deptId = activeDept.get(doc.getId());
            List<DoctorProfessionBriefDto> profs = profsByDoctor.getOrDefault(doc.getId(), List.of());
            boolean isHead = deptId != null && doc.getId().equals(activeHead.get(deptId));
            DoctorDto dto = new DoctorDto(doc.getId(), doc.getFullName(), doc.getNotes(),
                    doc.getOrderInDept(), profs, isHead);
            if (deptId == null) unassigned.add(dto);
            else byDept.computeIfAbsent(deptId, k -> new ArrayList<>()).add(dto);
        }

        List<DepartmentBoardDto> boards = departments.stream()
                .map(d -> new DepartmentBoardDto(d.getId(), d.getName(), d.getDisplayOrder(),
                        byDept.getOrDefault(d.getId(), List.of())))
                .toList();

        return new DoctorsBoardDto(boards, unassigned);
    }

    @Override
    @Transactional
    public DoctorDto createDoctor(CreateDoctorRequest req) {
        String fullName = requireName(req.fullName());
        if (doctorRepo.existsByFullName(fullName)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Лікар з таким ПІБ вже існує");
        }
        Department dept = findDepartmentOrThrow(req.departmentId());
        requireValidMonth(req.fromMonth());

        Doctor doc = new Doctor();
        doc.setFullName(fullName);
        doc.setNotes(blankToNull(req.notes()));
        doc.setOrderInDept(doctorRepo.findMaxOrderInDept() + 1);
        Doctor saved = doctorRepo.save(doc);

        setDepartmentFrom(saved.getId(), req.fromMonth(), dept.getId());
        return new DoctorDto(saved.getId(), saved.getFullName(), saved.getNotes(),
                saved.getOrderInDept(), List.of(), false);
    }

    @Override
    @Transactional
    public void updateDoctor(UUID id, UpdateDoctorRequest req) {
        Doctor doc = findDoctorOrThrow(id);
        String fullName = requireName(req.fullName());
        if (doctorRepo.existsByFullNameAndIdNot(fullName, id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Лікар з таким ПІБ вже існує");
        }
        doc.setFullName(fullName);
        doc.setNotes(blankToNull(req.notes()));
        doctorRepo.save(doc);
    }

    @Override
    @Transactional
    public void deleteDoctor(UUID id) {
        if (!doctorRepo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Лікаря не знайдено");
        }
        absenceRepo.deleteByDoctorId(id);
        docProfRepo.deleteByDoctorId(id);
        headPeriodRepo.deleteByDoctorId(id);
        deptPeriodRepo.deleteByDoctorId(id);
        doctorRepo.deleteById(id);
    }

    @Override
    @Transactional
    public void reorderDoctors(ReorderRequest req) {
        List<Doctor> all = doctorRepo.findAll();
        Map<UUID, Doctor> byId = all.stream().collect(Collectors.toMap(Doctor::getId, x -> x));
        for (ReorderRequest.OrderItem item : req.items()) {
            Doctor d = byId.get(item.id());
            if (d != null) d.setOrderInDept(item.newOrder());
        }
        doctorRepo.saveAll(all);
    }

    @Override
    @Transactional
    public void transferDoctor(UUID id, TransferDoctorRequest req) {
        findDoctorOrThrow(id);
        Department dept = findDepartmentOrThrow(req.departmentId());
        requireValidMonth(req.fromMonth());
        setDepartmentFrom(id, req.fromMonth(), dept.getId());
    }

    // =========================================================================
    // Професії лікаря (періоди)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<DoctorProfessionPeriodDto> getDoctorProfessions(UUID doctorId) {
        findDoctorOrThrow(doctorId);
        Map<UUID, String> names = professionRepo.findAll().stream()
                .collect(Collectors.toMap(Profession::getId, Profession::getName));
        return docProfRepo.findByDoctorIdOrderByValidFrom(doctorId).stream()
                .map(p -> new DoctorProfessionPeriodDto(p.getId(), p.getProfessionId(),
                        names.getOrDefault(p.getProfessionId(), "—"),
                        p.getValidFrom(), p.getValidTo(), p.getRate()))
                .toList();
    }

    @Override
    @Transactional
    public void assignProfession(UUID doctorId, AssignProfessionRequest req) {
        findDoctorOrThrow(doctorId);
        if (req.professionId() == null || !professionRepo.existsById(req.professionId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Професію не знайдено");
        }
        requireValidRange(req.validFrom(), req.validTo());
        BigDecimal rate = requireValidRate(req.rate());
        overwriteProfessionRange(doctorId, req.professionId(), req.validFrom(), req.validTo(), rate);
    }

    @Override
    @Transactional
    public void editProfessionPeriodRate(UUID periodId, EditRateRequest req) {
        DoctorProfessionPeriod p = docProfRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Період не знайдено"));
        p.setRate(requireValidRate(req.newRate()));
        docProfRepo.save(p);
        mergeAdjacentProfessionPeriods(p.getDoctorId(), p.getProfessionId());
    }

    @Override
    @Transactional
    public void updateProfessionPeriodDates(UUID periodId, UpdateProfessionDatesRequest req) {
        DoctorProfessionPeriod p = docProfRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Період не знайдено"));
        String from = req.validFrom();
        String to = req.validTo();
        requireValidRange(from, to);

        // Період не має перетинатися з іншими періодами цієї ж пари (лікар, професія).
        for (DoctorProfessionPeriod other : docProfRepo.findByPair(p.getDoctorId(), p.getProfessionId())) {
            if (other.getId().equals(periodId)) continue;
            if (rangesOverlap(from, to, other.getValidFrom(), other.getValidTo())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Період перетинається з іншим призначенням цієї професії");
            }
        }

        p.setValidFrom(from);
        p.setValidTo(to);
        docProfRepo.save(p);
        mergeAdjacentProfessionPeriods(p.getDoctorId(), p.getProfessionId());
    }

    /** Чи перетинаються інтервали [aFrom, aTo] та [bFrom, bTo] (null validTo = +∞). */
    private static boolean rangesOverlap(String aFrom, String aTo, String bFrom, String bTo) {
        return PeriodUtils.comparePeriods(aFrom, bTo) <= 0
                && PeriodUtils.comparePeriods(bFrom, aTo) <= 0;
    }

    @Override
    @Transactional
    public void deleteProfessionPeriod(UUID periodId) {
        if (!docProfRepo.existsById(periodId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Період не знайдено");
        }
        docProfRepo.deleteById(periodId);
    }

    // =========================================================================
    // Довідник професій
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<ProfessionDto> getProfessions() {
        return professionRepo.findAllByOrderByName().stream()
                .map(p -> new ProfessionDto(p.getId(), p.getName()))
                .toList();
    }

    @Override
    @Transactional
    public ProfessionDto createProfession(CreateProfessionRequest req) {
        String name = requireName(req.name());
        if (professionRepo.existsByName(name)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Професія з такою назвою вже існує");
        }
        BigDecimal dailyNorm = requireNonNegative(req.dailyNorm(), "Норма на день");
        BigDecimal duration = requireNonNegative(req.treatmentDuration(), "Тривалість лікування");
        if (!req.multiplyByDays() && duration.signum() == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Тривалість лікування має бути більшою за 0 (або увімкніть режим «Поліклініка»)");
        }

        Profession p = new Profession();
        p.setName(name);
        Profession saved = professionRepo.save(p);

        ProfessionNormPeriod norm = new ProfessionNormPeriod();
        norm.setProfessionId(saved.getId());
        norm.setValidFrom(BEGINNING);
        norm.setValidTo(null);
        norm.setDailyNorm(dailyNorm);
        norm.setTreatmentDuration(duration);
        norm.setMultiplyByDays(req.multiplyByDays());
        normPeriodRepo.save(norm);

        return new ProfessionDto(saved.getId(), saved.getName());
    }

    @Override
    @Transactional
    public void renameProfession(UUID id, RenameProfessionRequest req) {
        Profession p = findProfessionOrThrow(id);
        String name = requireName(req.name());
        if (professionRepo.existsByNameAndIdNot(name, id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Професія з такою назвою вже існує");
        }
        p.setName(name);
        professionRepo.save(p);
    }

    @Override
    @Transactional
    public void deleteProfession(UUID id) {
        if (!professionRepo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Професію не знайдено");
        }
        if (docProfRepo.existsByProfessionId(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Не можна видалити професію, призначену лікарям");
        }
        normPeriodRepo.deleteByProfessionId(id);
        professionRepo.deleteById(id);
    }

    // =========================================================================
    // Норми професії (періоди)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<NormPeriodDto> getNormPeriods(UUID professionId) {
        findProfessionOrThrow(professionId);
        return normPeriodRepo.findByProfessionIdOrderByValidFrom(professionId).stream()
                .map(this::toNormDto)
                .toList();
    }

    @Override
    @Transactional
    public void changeNorm(UUID professionId, NormChangeRequest req) {
        findProfessionOrThrow(professionId);
        requireValidRange(req.validFrom(), req.validTo());
        BigDecimal dailyNorm = requireNonNegative(req.dailyNorm(), "Норма на день");
        BigDecimal duration = requireNonNegative(req.treatmentDuration(), "Тривалість лікування");
        if (!req.multiplyByDays() && duration.signum() == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Тривалість лікування має бути більшою за 0 (або увімкніть режим «Поліклініка»)");
        }
        overwriteNormRange(professionId, req.validFrom(), req.validTo(), dailyNorm, duration, req.multiplyByDays());
    }

    @Override
    @Transactional
    public void editNormBoundary(UUID periodId, EditPeriodBoundaryRequest req) {
        ProfessionNormPeriod p = normPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Період не знайдено"));
        String newFrom = req.newValidFrom();
        requireValidMonth(newFrom);

        List<ProfessionNormPeriod> all = normPeriodRepo.findByProfessionIdOrderByValidFrom(p.getProfessionId());
        if (!all.isEmpty() && all.get(0).getId().equals(periodId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Не можна змінити межу першого періоду — він діє від початку");
        }
        if (p.getValidTo() != null && PeriodUtils.comparePeriods(newFrom, p.getValidTo()) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Початок періоду пізніший за його кінець");
        }

        ProfessionNormPeriod prev = null;
        for (ProfessionNormPeriod x : all) {
            if (x.getId().equals(periodId)) break;
            prev = x;
        }
        if (prev != null) {
            String trimmed = PeriodUtils.prevMonth(newFrom);
            if (PeriodUtils.comparePeriods(prev.getValidFrom(), trimmed) > 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Нова межа поглинає попередній період");
            }
            prev.setValidTo(trimmed);
            normPeriodRepo.save(prev);
        }
        p.setValidFrom(newFrom);
        normPeriodRepo.save(p);
        mergeAdjacentNormPeriods(p.getProfessionId());
    }

    @Override
    @Transactional
    public void deleteNormPeriod(UUID periodId) {
        ProfessionNormPeriod p = normPeriodRepo.findById(periodId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Період не знайдено"));
        List<ProfessionNormPeriod> all = normPeriodRepo.findByProfessionIdOrderByValidFrom(p.getProfessionId());
        if (all.size() == 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Професія повинна мати щонайменше один період норм");
        }
        int idx = indexOfById(all, periodId);
        if (idx == 0) {
            // Наступний період перебирає покриття від початку часів.
            ProfessionNormPeriod next = all.get(1);
            next.setValidFrom(BEGINNING);
            normPeriodRepo.save(next);
        } else {
            // Попередній поглинає видалений.
            ProfessionNormPeriod prev = all.get(idx - 1);
            prev.setValidTo(p.getValidTo());
            normPeriodRepo.save(prev);
        }
        normPeriodRepo.delete(p);
        mergeAdjacentNormPeriods(p.getProfessionId());
    }

    // =========================================================================
    // Пропуски
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<AbsenceDto> getAbsences(UUID doctorId) {
        findDoctorOrThrow(doctorId);
        return absenceRepo.findByDoctorIdOrderByStartDate(doctorId).stream()
                .map(a -> new AbsenceDto(a.getId(), a.getType().name(), a.getStartDate(), a.getEndDate(),
                        WorkingDays.between(a.getStartDate(), a.getEndDate())))
                .toList();
    }

    @Override
    @Transactional
    public AbsenceDto addAbsence(UUID doctorId, SaveAbsenceRequest req) {
        findDoctorOrThrow(doctorId);
        AbsenceType type = parseAbsenceType(req.type());
        requireValidDates(req.startDate(), req.endDate());

        DoctorAbsence a = new DoctorAbsence();
        a.setDoctorId(doctorId);
        a.setType(type);
        a.setStartDate(req.startDate());
        a.setEndDate(req.endDate());
        DoctorAbsence saved = absenceRepo.save(a);
        return new AbsenceDto(saved.getId(), saved.getType().name(), saved.getStartDate(), saved.getEndDate(),
                WorkingDays.between(saved.getStartDate(), saved.getEndDate()));
    }

    @Override
    @Transactional
    public void updateAbsence(UUID absenceId, SaveAbsenceRequest req) {
        DoctorAbsence a = absenceRepo.findById(absenceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Пропуск не знайдено"));
        a.setType(parseAbsenceType(req.type()));
        requireValidDates(req.startDate(), req.endDate());
        a.setStartDate(req.startDate());
        a.setEndDate(req.endDate());
        absenceRepo.save(a);
    }

    @Override
    @Transactional
    public void deleteAbsence(UUID absenceId) {
        if (!absenceRepo.existsById(absenceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Пропуск не знайдено");
        }
        absenceRepo.deleteById(absenceId);
    }

    // =========================================================================
    // Обрахунок плану
    // =========================================================================

    /**
     * План на місяць (еквівалент аркуша "Підрахунок плану" з Excel):
     *   планНа1Ставку = поліклініка ? норма × робочіДні : норма × робочіДні / тривалість
     *   Q = Σ(планНа1Ставку × ставка)
     *   R = завідувач ? Q/2 : Q
     *   план = R × (робочіДні − пропускДні) / робочіДні
     */
    @Override
    @Transactional(readOnly = true)
    public PlanReportDto calculatePlan(String month) {
        requireValidMonth(month);
        YearMonth ym;
        try {
            ym = YearMonth.parse(month);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Невірний місяць: " + month);
        }
        LocalDate monthStart = ym.atDay(1);
        LocalDate monthEnd = ym.atEndOfMonth();
        int workingDays = WorkingDays.inMonth(ym);

        List<Department> departments = departmentRepo.findAllByOrderByDisplayOrder();
        List<Doctor> doctors = doctorRepo.findAllByOrderByOrderInDept();

        Map<UUID, UUID> activeDept = deptPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(DoctorDepartmentPeriod::getDoctorId,
                        DoctorDepartmentPeriod::getDepartmentId, (a, b) -> a));
        Map<UUID, UUID> activeHead = headPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(DepartmentHeadPeriod::getDepartmentId,
                        DepartmentHeadPeriod::getDoctorId, (a, b) -> a));
        Map<UUID, String> professionNames = professionRepo.findAll().stream()
                .collect(Collectors.toMap(Profession::getId, Profession::getName));
        Map<UUID, ProfessionNormPeriod> normsByProfession = normPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(ProfessionNormPeriod::getProfessionId, n -> n, (a, b) -> a));

        Map<UUID, List<DoctorProfessionPeriod>> profsByDoctor = new HashMap<>();
        for (DoctorProfessionPeriod p : docProfRepo.findAllActiveAt(month)) {
            profsByDoctor.computeIfAbsent(p.getDoctorId(), k -> new ArrayList<>()).add(p);
        }

        Map<UUID, List<DoctorAbsence>> absencesByDoctor = new HashMap<>();
        for (DoctorAbsence a : absenceRepo.findOverlapping(monthStart, monthEnd)) {
            absencesByDoctor.computeIfAbsent(a.getDoctorId(), k -> new ArrayList<>()).add(a);
        }

        Map<UUID, List<PlanRowDto>> rowsByDept = new HashMap<>();
        for (Doctor doc : doctors) {
            UUID deptId = activeDept.get(doc.getId());
            if (deptId == null) continue; // поза відділенням у цьому місяці — у звіт не потрапляє
            boolean isHead = doc.getId().equals(activeHead.get(deptId));

            List<PlanProfessionDto> profDtos = new ArrayList<>();
            BigDecimal basePlan = BigDecimal.ZERO;
            for (DoctorProfessionPeriod dp : profsByDoctor.getOrDefault(doc.getId(), List.of())) {
                ProfessionNormPeriod norm = normsByProfession.get(dp.getProfessionId());
                BigDecimal planPerRate = planPerRate(norm, workingDays);
                BigDecimal contribution = planPerRate.multiply(dp.getRate());
                basePlan = basePlan.add(contribution);
                profDtos.add(new PlanProfessionDto(
                        professionNames.getOrDefault(dp.getProfessionId(), "—"),
                        dp.getRate(), round(planPerRate), round(contribution)));
            }
            profDtos.sort(Comparator.comparing(PlanProfessionDto::professionName));

            BigDecimal headAdjusted = isHead ? basePlan.divide(TWO, MC) : basePlan;

            int vacation = 0, sick = 0, trip = 0;
            for (DoctorAbsence a : absencesByDoctor.getOrDefault(doc.getId(), List.of())) {
                LocalDate from = a.getStartDate().isBefore(monthStart) ? monthStart : a.getStartDate();
                LocalDate to = a.getEndDate().isAfter(monthEnd) ? monthEnd : a.getEndDate();
                int d = WorkingDays.between(from, to);
                switch (a.getType()) {
                    case VACATION -> vacation += d;
                    case SICK -> sick += d;
                    case BUSINESS_TRIP -> trip += d;
                }
            }
            int absenceDays = Math.min(vacation + sick + trip, workingDays);

            BigDecimal finalPlan = BigDecimal.ZERO;
            if (workingDays > 0) {
                finalPlan = headAdjusted
                        .multiply(BigDecimal.valueOf(workingDays - absenceDays))
                        .divide(BigDecimal.valueOf(workingDays), MC);
            }

            rowsByDept.computeIfAbsent(deptId, k -> new ArrayList<>()).add(new PlanRowDto(
                    doc.getId(), doc.getFullName(), isHead, profDtos,
                    round(basePlan), round(headAdjusted),
                    workingDays, absenceDays, vacation, sick, trip,
                    round(finalPlan)));
        }

        List<PlanDepartmentDto> deptDtos = new ArrayList<>();
        BigDecimal grandTotal = BigDecimal.ZERO;
        for (Department d : departments) {
            List<PlanRowDto> rows = rowsByDept.getOrDefault(d.getId(), List.of());
            BigDecimal total = rows.stream()
                    .map(PlanRowDto::finalPlan)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            grandTotal = grandTotal.add(total);
            deptDtos.add(new PlanDepartmentDto(d.getId(), d.getName(), rows, round(total)));
        }

        return new PlanReportDto(month, workingDays, deptDtos, round(grandTotal));
    }

    /** IFERROR-аналог: якщо норм немає або ділення на 0 — внесок 0. */
    private static BigDecimal planPerRate(ProfessionNormPeriod norm, int workingDays) {
        if (norm == null) return BigDecimal.ZERO;
        BigDecimal base = norm.getDailyNorm().multiply(BigDecimal.valueOf(workingDays));
        if (norm.isMultiplyByDays()) return base;
        if (norm.getTreatmentDuration().signum() == 0) return BigDecimal.ZERO;
        return base.divide(norm.getTreatmentDuration(), MC);
    }

    private static BigDecimal round(BigDecimal v) {
        return v.setScale(OUT_SCALE, RoundingMode.HALF_UP);
    }

    private static AbsenceType parseAbsenceType(String raw) {
        if (raw == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть тип пропуску");
        try {
            return AbsenceType.valueOf(raw);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Невідомий тип пропуску: " + raw);
        }
    }

    private static void requireValidDates(LocalDate start, LocalDate end) {
        if (start == null || end == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Вкажіть дати початку та кінця");
        }
        if (start.isAfter(end)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Дата початку пізніша за дату кінця");
        }
    }

    // =========================================================================
    // Довідник для інших модулів (мапінг лікарів на імпорті)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public DoctorDirectoryDto getDoctorDirectory() {
        String month = YearMonth.now().toString();
        List<Department> departments = departmentRepo.findAllByOrderByDisplayOrder();
        List<Doctor> doctors = doctorRepo.findAllByOrderByOrderInDept();

        Map<UUID, UUID> activeDept = deptPeriodRepo.findAllActiveAt(month).stream()
                .collect(Collectors.toMap(DoctorDepartmentPeriod::getDoctorId,
                        DoctorDepartmentPeriod::getDepartmentId, (a, b) -> a));

        Map<UUID, List<DoctorRefDto>> byDept = new HashMap<>();
        List<DoctorRefDto> unassigned = new ArrayList<>();
        for (Doctor d : doctors) {
            DoctorRefDto ref = new DoctorRefDto(d.getId(), d.getFullName());
            UUID deptId = activeDept.get(d.getId());
            if (deptId == null) unassigned.add(ref);
            else byDept.computeIfAbsent(deptId, k -> new ArrayList<>()).add(ref);
        }

        List<DoctorDirectoryDto.Dept> deptDtos = departments.stream()
                .map(d -> new DoctorDirectoryDto.Dept(d.getId(), d.getName(),
                        byDept.getOrDefault(d.getId(), List.of())))
                .toList();
        return new DoctorDirectoryDto(deptDtos, unassigned);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, String> getDoctorNamesByIds(java.util.Collection<UUID> ids) {
        if (ids == null || ids.isEmpty()) return Map.of();
        return doctorRepo.findAllById(ids).stream()
                .collect(Collectors.toMap(Doctor::getId, Doctor::getFullName));
    }

    @Override
    @Transactional
    public DoctorRefDto createDoctorInDepartment(String fullName, UUID departmentId) {
        DoctorDto created = createDoctor(new CreateDoctorRequest(
                fullName, null, departmentId, YearMonth.now().toString()));
        return new DoctorRefDto(created.id(), created.fullName());
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, DoctorPlacementDto> getDoctorPlacements(java.util.Collection<UUID> doctorIds, String month) {
        if (doctorIds == null || doctorIds.isEmpty() || !PeriodUtils.isValidPeriod(month)) return Map.of();
        java.util.Set<UUID> wanted = new java.util.HashSet<>(doctorIds);

        Map<UUID, UUID> activeDept = deptPeriodRepo.findAllActiveAt(month).stream()
                .filter(p -> wanted.contains(p.getDoctorId()))
                .collect(Collectors.toMap(DoctorDepartmentPeriod::getDoctorId,
                        DoctorDepartmentPeriod::getDepartmentId, (a, b) -> a));
        if (activeDept.isEmpty()) return Map.of();

        Map<UUID, Department> deptById = departmentRepo.findAllById(new java.util.HashSet<>(activeDept.values()))
                .stream().collect(Collectors.toMap(Department::getId, d -> d));
        Map<UUID, Integer> orderByDoctor = doctorRepo.findAllById(wanted).stream()
                .collect(Collectors.toMap(Doctor::getId, Doctor::getOrderInDept));

        Map<UUID, DoctorPlacementDto> result = new HashMap<>();
        activeDept.forEach((doctorId, deptId) -> {
            Department d = deptById.get(deptId);
            if (d == null) return;
            result.put(doctorId, new DoctorPlacementDto(d.getId(), d.getName(), d.getDisplayOrder(),
                    orderByDoctor.getOrDefault(doctorId, 0)));
        });
        return result;
    }

    // =========================================================================
    // Часові рушії
    // =========================================================================

    /** Приналежність до відділення: open-ended зміна з місяця from. */
    private void setDepartmentFrom(UUID doctorId, String from, UUID departmentId) {
        deptPeriodRepo.deleteAll(deptPeriodRepo.findByDoctorIdAndValidFromGreaterThanEqual(doctorId, from));
        deptPeriodRepo.findLeftCrossing(doctorId, from).stream().findFirst().ifPresent(p -> {
            p.setValidTo(PeriodUtils.prevMonth(from));
            deptPeriodRepo.save(p);
        });
        DoctorDepartmentPeriod np = new DoctorDepartmentPeriod();
        np.setDoctorId(doctorId);
        np.setValidFrom(from);
        np.setValidTo(null);
        np.setDepartmentId(departmentId);
        deptPeriodRepo.save(np);
        mergeAdjacentDeptPeriods(doctorId);
    }

    /**
     * Перезаписати діапазон [from, to] новим значенням ставки для пари (лікар, професія).
     * to == null = відкритий. Розрізає/обрізає/видаляє наявні періоди. Дірки дозволені.
     */
    private void overwriteProfessionRange(UUID doctorId, UUID professionId, String from, String to, BigDecimal rate) {
        List<DoctorProfessionPeriod> existing = docProfRepo.findByPair(doctorId, professionId);
        List<DoctorProfessionPeriod> toDelete = new ArrayList<>();
        List<DoctorProfessionPeriod> toSave = new ArrayList<>();

        for (DoctorProfessionPeriod p : existing) {
            if (p.getValidTo() != null && PeriodUtils.comparePeriods(p.getValidTo(), from) < 0) continue; // цілком лівіше
            if (to != null && PeriodUtils.comparePeriods(p.getValidFrom(), to) > 0) continue;             // цілком правіше

            boolean keepLeft = PeriodUtils.comparePeriods(p.getValidFrom(), from) < 0;
            boolean keepRight = to != null && PeriodUtils.comparePeriods(p.getValidTo(), to) > 0; // null validTo = +∞ > to

            if (keepLeft && keepRight) {
                String oldTo = p.getValidTo();
                BigDecimal oldRate = p.getRate();
                p.setValidTo(PeriodUtils.prevMonth(from));
                toSave.add(p);
                toSave.add(buildProfPeriod(doctorId, professionId, PeriodUtils.nextMonth(to), oldTo, oldRate));
            } else if (keepLeft) {
                p.setValidTo(PeriodUtils.prevMonth(from));
                toSave.add(p);
            } else if (keepRight) {
                p.setValidFrom(PeriodUtils.nextMonth(to));
                toSave.add(p);
            } else {
                toDelete.add(p);
            }
        }
        docProfRepo.deleteAll(toDelete);
        docProfRepo.saveAll(toSave);
        docProfRepo.save(buildProfPeriod(doctorId, professionId, from, to, rate));
        mergeAdjacentProfessionPeriods(doctorId, professionId);
    }

    /** Перезаписати діапазон норм професії. Безперервність зберігається (перший період = BEGINNING). */
    private void overwriteNormRange(UUID professionId, String from, String to,
                                    BigDecimal dailyNorm, BigDecimal duration, boolean multiplyByDays) {
        List<ProfessionNormPeriod> existing = normPeriodRepo.findByProfessionIdOrderByValidFrom(professionId);
        List<ProfessionNormPeriod> toDelete = new ArrayList<>();
        List<ProfessionNormPeriod> toSave = new ArrayList<>();

        for (ProfessionNormPeriod p : existing) {
            if (p.getValidTo() != null && PeriodUtils.comparePeriods(p.getValidTo(), from) < 0) continue;
            if (to != null && PeriodUtils.comparePeriods(p.getValidFrom(), to) > 0) continue;

            boolean keepLeft = PeriodUtils.comparePeriods(p.getValidFrom(), from) < 0;
            boolean keepRight = to != null && PeriodUtils.comparePeriods(p.getValidTo(), to) > 0;

            if (keepLeft && keepRight) {
                String oldTo = p.getValidTo();
                ProfessionNormPeriod right = buildNormPeriod(professionId, PeriodUtils.nextMonth(to), oldTo,
                        p.getDailyNorm(), p.getTreatmentDuration(), p.isMultiplyByDays());
                p.setValidTo(PeriodUtils.prevMonth(from));
                toSave.add(p);
                toSave.add(right);
            } else if (keepLeft) {
                p.setValidTo(PeriodUtils.prevMonth(from));
                toSave.add(p);
            } else if (keepRight) {
                p.setValidFrom(PeriodUtils.nextMonth(to));
                toSave.add(p);
            } else {
                toDelete.add(p);
            }
        }
        normPeriodRepo.deleteAll(toDelete);
        normPeriodRepo.saveAll(toSave);
        normPeriodRepo.save(buildNormPeriod(professionId, from, to, dailyNorm, duration, multiplyByDays));
        mergeAdjacentNormPeriods(professionId);
    }

    private void mergeAdjacentDeptPeriods(UUID doctorId) {
        List<DoctorDepartmentPeriod> all = deptPeriodRepo.findByDoctorIdOrderByValidFrom(doctorId);
        for (int i = 0; i < all.size() - 1; i++) {
            DoctorDepartmentPeriod cur = all.get(i);
            DoctorDepartmentPeriod next = all.get(i + 1);
            if (adjacent(cur.getValidTo(), next.getValidFrom())
                    && cur.getDepartmentId().equals(next.getDepartmentId())) {
                cur.setValidTo(next.getValidTo());
                deptPeriodRepo.save(cur);
                deptPeriodRepo.delete(next);
                mergeAdjacentDeptPeriods(doctorId);
                return;
            }
        }
    }

    private void mergeAdjacentHeadPeriods(UUID departmentId) {
        List<DepartmentHeadPeriod> all = headPeriodRepo.findByDepartmentIdOrderByValidFrom(departmentId);
        for (int i = 0; i < all.size() - 1; i++) {
            DepartmentHeadPeriod cur = all.get(i);
            DepartmentHeadPeriod next = all.get(i + 1);
            if (adjacent(cur.getValidTo(), next.getValidFrom())
                    && cur.getDoctorId().equals(next.getDoctorId())) {
                cur.setValidTo(next.getValidTo());
                headPeriodRepo.save(cur);
                headPeriodRepo.delete(next);
                mergeAdjacentHeadPeriods(departmentId);
                return;
            }
        }
    }

    private void mergeAdjacentProfessionPeriods(UUID doctorId, UUID professionId) {
        List<DoctorProfessionPeriod> all = docProfRepo.findByPair(doctorId, professionId);
        for (int i = 0; i < all.size() - 1; i++) {
            DoctorProfessionPeriod cur = all.get(i);
            DoctorProfessionPeriod next = all.get(i + 1);
            if (adjacent(cur.getValidTo(), next.getValidFrom())
                    && cur.getRate().compareTo(next.getRate()) == 0) {
                cur.setValidTo(next.getValidTo());
                docProfRepo.save(cur);
                docProfRepo.delete(next);
                mergeAdjacentProfessionPeriods(doctorId, professionId);
                return;
            }
        }
    }

    private void mergeAdjacentNormPeriods(UUID professionId) {
        List<ProfessionNormPeriod> all = normPeriodRepo.findByProfessionIdOrderByValidFrom(professionId);
        for (int i = 0; i < all.size() - 1; i++) {
            ProfessionNormPeriod cur = all.get(i);
            ProfessionNormPeriod next = all.get(i + 1);
            if (adjacent(cur.getValidTo(), next.getValidFrom()) && sameNorm(cur, next)) {
                cur.setValidTo(next.getValidTo());
                normPeriodRepo.save(cur);
                normPeriodRepo.delete(next);
                mergeAdjacentNormPeriods(professionId);
                return;
            }
        }
    }

    /** true, якщо період, що закінчується validTo, безпосередньо передує періоду, що починається validFrom. */
    private static boolean adjacent(String validTo, String validFrom) {
        return validTo != null && PeriodUtils.nextMonth(validTo).equals(validFrom);
    }

    private static boolean sameNorm(ProfessionNormPeriod a, ProfessionNormPeriod b) {
        return a.getDailyNorm().compareTo(b.getDailyNorm()) == 0
                && a.getTreatmentDuration().compareTo(b.getTreatmentDuration()) == 0
                && a.isMultiplyByDays() == b.isMultiplyByDays();
    }

    private static DoctorProfessionPeriod buildProfPeriod(UUID doctorId, UUID professionId,
                                                          String from, String to, BigDecimal rate) {
        DoctorProfessionPeriod p = new DoctorProfessionPeriod();
        p.setDoctorId(doctorId);
        p.setProfessionId(professionId);
        p.setValidFrom(from);
        p.setValidTo(to);
        p.setRate(rate);
        return p;
    }

    private static ProfessionNormPeriod buildNormPeriod(UUID professionId, String from, String to,
                                                        BigDecimal dailyNorm, BigDecimal duration, boolean mbd) {
        ProfessionNormPeriod p = new ProfessionNormPeriod();
        p.setProfessionId(professionId);
        p.setValidFrom(from);
        p.setValidTo(to);
        p.setDailyNorm(dailyNorm);
        p.setTreatmentDuration(duration);
        p.setMultiplyByDays(mbd);
        return p;
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private static int indexOfById(List<ProfessionNormPeriod> list, UUID id) {
        for (int i = 0; i < list.size(); i++) {
            if (id.equals(list.get(i).getId())) return i;
        }
        return -1;
    }

    private Department findDepartmentOrThrow(UUID id) {
        if (id == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть відділення");
        return departmentRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Відділення не знайдено"));
    }

    private Doctor findDoctorOrThrow(UUID id) {
        return doctorRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Лікаря не знайдено"));
    }

    private Profession findProfessionOrThrow(UUID id) {
        return professionRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Професію не знайдено"));
    }

    private NormPeriodDto toNormDto(ProfessionNormPeriod p) {
        return new NormPeriodDto(p.getId(), p.getValidFrom(), p.getValidTo(),
                p.getDailyNorm(), p.getTreatmentDuration(), p.isMultiplyByDays());
    }

    private static String requireName(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Вкажіть назву");
        }
        return raw.trim();
    }

    private static void requireValidMonth(String month) {
        if (!PeriodUtils.isValidPeriod(month)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Невірний формат місяця (очікується РРРР-ММ)");
        }
    }

    private static void requireValidRange(String from, String to) {
        requireValidMonth(from);
        if (to != null) {
            requireValidMonth(to);
            if (PeriodUtils.comparePeriods(from, to) > 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Початок періоду пізніший за його кінець");
            }
        }
    }

    private static BigDecimal requireValidRate(BigDecimal rate) {
        if (rate == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть ставку");
        boolean allowed = ALLOWED_RATES.stream().anyMatch(r -> r.compareTo(rate) == 0);
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Недопустима ставка. Дозволені: 0.25, 0.5, 0.75, 1, 1.25, 1.5");
        }
        return rate;
    }

    private static BigDecimal requireNonNegative(BigDecimal v, String label) {
        if (v == null || v.signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " має бути невід'ємним числом");
        }
        return v;
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
