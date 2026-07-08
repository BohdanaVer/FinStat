package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ColumnFormulaPeriodRepository extends JpaRepository<ColumnFormulaPeriod, UUID> {

    List<ColumnFormulaPeriod> findByColumnIdAndPackageCode(UUID columnId, String packageCode);

    List<ColumnFormulaPeriod> findByColumnId(UUID columnId);

    @Query("SELECT p FROM ColumnFormulaPeriod p WHERE p.columnId = :cid AND p.packageCode = :pkg AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<ColumnFormulaPeriod> findActiveAt(@Param("cid") UUID cid, @Param("pkg") String pkg, @Param("month") String month);

    // Periods that start BEFORE `from` and either have no end or end at/after `from`
    @Query("SELECT p FROM ColumnFormulaPeriod p WHERE p.columnId = :cid AND p.packageCode = :pkg AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<ColumnFormulaPeriod> findLeftCrossing(@Param("cid") UUID cid, @Param("pkg") String pkg, @Param("from") String from);

    // Periods starting AFTER `from` but before/at `to`, and ending after `to` or open-ended
    @Query("SELECT p FROM ColumnFormulaPeriod p WHERE p.columnId = :cid AND p.packageCode = :pkg AND p.validFrom > :from AND p.validFrom <= :to AND (p.validTo IS NULL OR p.validTo > :to)")
    List<ColumnFormulaPeriod> findRightCrossing(@Param("cid") UUID cid, @Param("pkg") String pkg, @Param("from") String from, @Param("to") String to);

    // Periods fully inside [from, to]
    @Query("SELECT p FROM ColumnFormulaPeriod p WHERE p.columnId = :cid AND p.packageCode = :pkg AND p.validFrom >= :from AND p.validTo IS NOT NULL AND p.validTo <= :to")
    List<ColumnFormulaPeriod> findInsideRange(@Param("cid") UUID cid, @Param("pkg") String pkg, @Param("from") String from, @Param("to") String to);

    List<ColumnFormulaPeriod> findByColumnIdAndPackageCodeAndValidFromGreaterThanEqual(UUID columnId, String packageCode, String validFrom);

    @Modifying
    void deleteByColumnId(UUID columnId);
}
