package com.finstat.backend.coefficients;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CoefficientTextPeriodRepository extends JpaRepository<CoefficientTextPeriod, UUID> {

    List<CoefficientTextPeriod> findByCoefficientIdOrderByValidFrom(UUID coeffId);

    @Query("SELECT p FROM CoefficientTextPeriod p WHERE p.coefficientId = :coeffId AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<CoefficientTextPeriod> findActiveAt(@Param("coeffId") UUID coeffId, @Param("month") String month);

    List<CoefficientTextPeriod> findByCoefficientIdAndValidFromGreaterThanEqual(UUID coeffId, String validFrom);

    @Query("SELECT p FROM CoefficientTextPeriod p WHERE p.coefficientId = :cid AND p.validFrom > :from AND p.validFrom <= :to AND (p.validTo IS NULL OR p.validTo > :to)")
    List<CoefficientTextPeriod> findRightCrossing(@Param("cid") UUID cid, @Param("from") String from, @Param("to") String to);

    @Query("SELECT p FROM CoefficientTextPeriod p WHERE p.coefficientId = :cid AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<CoefficientTextPeriod> findLeftCrossing(@Param("cid") UUID cid, @Param("from") String from);

    @Query("SELECT p FROM CoefficientTextPeriod p WHERE p.coefficientId = :cid AND p.validFrom >= :from AND p.validTo IS NOT NULL AND p.validTo <= :to")
    List<CoefficientTextPeriod> findInsideRange(@Param("cid") UUID cid, @Param("from") String from, @Param("to") String to);

    @Modifying
    @Query("DELETE FROM CoefficientTextPeriod p WHERE p.coefficientId = :coeffId")
    void deleteByCoefficientId(@Param("coeffId") UUID coeffId);
}
