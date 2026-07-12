package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

interface CaseAdjustmentRepository extends JpaRepository<CaseAdjustment, UUID> {

    long countByReportYearIsNotNullAndReportMonthIsNotNull();

    @EntityGraph(attributePaths = {"medicalCase"})
    List<CaseAdjustment> findByReportYearAndReportMonth(Integer year, Integer month);

    /** Inclusive (year,month) range as a single yyyy*100+mm key comparison. */
    @EntityGraph(attributePaths = {"medicalCase"})
    @Query("SELECT a FROM CaseAdjustment a WHERE a.reportYear IS NOT NULL AND a.reportMonth IS NOT NULL "
         + "AND (a.reportYear * 100 + a.reportMonth) BETWEEN :fromKey AND :toKey ORDER BY a.reportYear, a.reportMonth")
    List<CaseAdjustment> findByReportPeriodBetween(@Param("fromKey") int fromKey, @Param("toKey") int toKey);

    List<CaseAdjustment> findByMedicalCaseIdIn(Collection<UUID> caseIds);

    @Query("SELECT DISTINCT a.reportYear * 100 + a.reportMonth FROM CaseAdjustment a WHERE a.reportYear IS NOT NULL AND a.reportMonth IS NOT NULL ORDER BY 1")
    List<Integer> findDistinctYearMonths();

    List<CaseAdjustment> findByMedicalCaseIdIsNullAndIdEmzRefIn(Collection<String> refs);

    @Modifying
    @Query("DELETE FROM CaseAdjustment a WHERE a.reportYear = :year AND a.reportMonth = :month")
    void deleteByReportYearAndReportMonth(@Param("year") int year, @Param("month") int month);
}
