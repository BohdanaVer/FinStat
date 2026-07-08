package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface MedicalCaseRepository extends JpaRepository<MedicalCase, UUID>,
        JpaSpecificationExecutor<MedicalCase> {

    Optional<MedicalCase> findByIdEmz(String idEmz);

    List<MedicalCase> findAllByIdEmzIn(Collection<String> idEmzList);

    List<MedicalCase> findByReportYearAndReportMonth(Integer year, Integer month);

    long countByReportYearIsNotNullAndReportMonthIsNotNull();

    long countByReportPayableAmountIsNotNull();

    @Query("SELECT DISTINCT m.reportYear * 100 + m.reportMonth FROM MedicalCase m WHERE m.reportYear IS NOT NULL AND m.reportMonth IS NOT NULL ORDER BY 1")
    List<Integer> findDistinctYearMonths();

    @Query("SELECT DISTINCT m.reportYear * 100 + m.reportMonth FROM MedicalCase m WHERE m.reportYear IS NOT NULL AND m.reportMonth IS NOT NULL AND m.reportPayableAmount IS NOT NULL ORDER BY 1")
    List<Integer> findDistinctYearMonthsWithPayableAmount();
}
