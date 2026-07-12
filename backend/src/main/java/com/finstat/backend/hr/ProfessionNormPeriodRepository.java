package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ProfessionNormPeriodRepository extends JpaRepository<ProfessionNormPeriod, UUID> {

    List<ProfessionNormPeriod> findByProfessionIdOrderByValidFrom(UUID professionId);

    @Query("SELECT p FROM ProfessionNormPeriod p WHERE p.professionId = :professionId " +
           "AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<ProfessionNormPeriod> findActiveAt(@Param("professionId") UUID professionId,
                                                @Param("month") String month);

    @Query("SELECT p FROM ProfessionNormPeriod p WHERE p.validFrom <= :month " +
           "AND (p.validTo IS NULL OR p.validTo >= :month)")
    List<ProfessionNormPeriod> findAllActiveAt(@Param("month") String month);

    List<ProfessionNormPeriod> findByProfessionIdAndValidFromGreaterThanEqual(UUID professionId, String validFrom);

    @Query("SELECT p FROM ProfessionNormPeriod p WHERE p.professionId = :pid " +
           "AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<ProfessionNormPeriod> findLeftCrossing(@Param("pid") UUID pid, @Param("from") String from);

    @Modifying
    @Query("DELETE FROM ProfessionNormPeriod p WHERE p.professionId = :professionId")
    void deleteByProfessionId(@Param("professionId") UUID professionId);
}
