package com.finstat.backend.coefficients;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CoefficientMapPeriodRepository extends JpaRepository<CoefficientMapPeriod, UUID> {

    List<CoefficientMapPeriod> findByEntryIdOrderByValidFrom(UUID entryId);

    @Query("SELECT p FROM CoefficientMapPeriod p WHERE p.entryId = :entryId AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<CoefficientMapPeriod> findActiveAt(@Param("entryId") UUID entryId, @Param("month") String month);

    List<CoefficientMapPeriod> findByEntryIdAndValidFromGreaterThanEqual(UUID entryId, String validFrom);

    @Query("SELECT p FROM CoefficientMapPeriod p WHERE p.entryId = :eid AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<CoefficientMapPeriod> findLeftCrossing(@Param("eid") UUID eid, @Param("from") String from);

    @Query("SELECT p FROM CoefficientMapPeriod p WHERE p.entryId = :eid AND p.validFrom > :from AND p.validFrom <= :to AND (p.validTo IS NULL OR p.validTo > :to)")
    List<CoefficientMapPeriod> findRightCrossing(@Param("eid") UUID eid, @Param("from") String from, @Param("to") String to);

    @Query("SELECT p FROM CoefficientMapPeriod p WHERE p.entryId = :eid AND p.validFrom >= :from AND p.validTo IS NOT NULL AND p.validTo <= :to")
    List<CoefficientMapPeriod> findInsideRange(@Param("eid") UUID eid, @Param("from") String from, @Param("to") String to);

    @Modifying
    @Query("DELETE FROM CoefficientMapPeriod p WHERE p.entryId = :entryId")
    void deleteByEntryId(@Param("entryId") UUID entryId);
}
