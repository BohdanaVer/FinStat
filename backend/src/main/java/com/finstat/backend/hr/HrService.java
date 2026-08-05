package com.finstat.backend.hr;

import com.finstat.backend.hr.dto.*;

import java.util.List;
import java.util.UUID;

/**
 * Публічний контракт модуля "Кадри".
 * Усі "історичні" факти прив'язані до місяця у форматі "YYYY-MM".
 */
public interface HrService {

    // --- Відділення ---
    List<DepartmentDto> getDepartments();
    DepartmentDto createDepartment(CreateDepartmentRequest req);
    void renameDepartment(UUID id, RenameDepartmentRequest req);
    void deleteDepartment(UUID id);
    void reorderDepartments(ReorderRequest req);

    /** Призначити/зняти завідувача відділення з місяця. */
    void setDepartmentHead(UUID departmentId, SetHeadRequest req);

    // --- Лікарі (дошка на місяць) ---
    DoctorsBoardDto getBoard(String month);
    DoctorDto createDoctor(CreateDoctorRequest req);
    void updateDoctor(UUID id, UpdateDoctorRequest req);
    void deleteDoctor(UUID id);
    void reorderDoctors(ReorderRequest req);
    void transferDoctor(UUID id, TransferDoctorRequest req);

    // --- Професії лікаря (періоди) ---
    List<DoctorProfessionPeriodDto> getDoctorProfessions(UUID doctorId);
    void assignProfession(UUID doctorId, AssignProfessionRequest req);
    void updateProfessionPeriodDates(UUID periodId, UpdateProfessionDatesRequest req);
    void editProfessionPeriodRate(UUID periodId, EditRateRequest req);
    void deleteProfessionPeriod(UUID periodId);

    // --- Довідник професій ---
    List<ProfessionDto> getProfessions();
    ProfessionDto createProfession(CreateProfessionRequest req);
    void renameProfession(UUID id, RenameProfessionRequest req);
    void deleteProfession(UUID id);

    // --- Норми професії (періоди) ---
    List<NormPeriodDto> getNormPeriods(UUID professionId);
    void changeNorm(UUID professionId, NormChangeRequest req);
    void editNormBoundary(UUID periodId, EditPeriodBoundaryRequest req);
    void deleteNormPeriod(UUID periodId);

    // --- Пропуски (відпустка / лікарняний / відрядження) ---
    List<AbsenceDto> getAbsences(UUID doctorId);
    AbsenceDto addAbsence(UUID doctorId, SaveAbsenceRequest req);
    void updateAbsence(UUID absenceId, SaveAbsenceRequest req);
    void deleteAbsence(UUID absenceId);

    // --- Обрахунок плану ---
    PlanReportDto calculatePlan(String month);

    // --- Довідник для інших модулів (напр. мапінг лікарів на імпорті) ---
    /** Лікарі, згруповані по відділеннях (у порядку з Кадрів), резолв на поточний місяць. */
    DoctorDirectoryDto getDoctorDirectory();
    /** ПІБ за id — для відображення імені замість id у чужих таблицях. */
    java.util.Map<UUID, String> getDoctorNamesByIds(java.util.Collection<UUID> ids);
    /** Створити лікаря з призначенням у відділення з поточного місяця (для «додати нового» при мапінгу). */
    DoctorRefDto createDoctorInDepartment(String fullName, UUID departmentId);

    /** Розташування лікарів на місяць (відділення + порядки) — для групування зведеного звіту. */
    java.util.Map<UUID, DoctorPlacementDto> getDoctorPlacements(java.util.Collection<UUID> doctorIds, String month);
}
