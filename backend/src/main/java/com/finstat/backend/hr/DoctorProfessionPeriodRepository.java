package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

interface DoctorProfessionPeriodRepository extends JpaRepository<DoctorProfessionPeriod, UUID> {

    List<DoctorProfessionPeriod> findByDoctorIdOrderByValidFrom(UUID doctorId);

    /** Усі професії лікаря, активні на місяць. */
    @Query("SELECT p FROM DoctorProfessionPeriod p WHERE p.doctorId = :doctorId " +
           "AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    List<DoctorProfessionPeriod> findActiveAtForDoctor(@Param("doctorId") UUID doctorId,
                                                       @Param("month") String month);

    /** Усі активні призначення на місяць (для дошки / обрахунку плану — уникає N+1). */
    @Query("SELECT p FROM DoctorProfessionPeriod p WHERE p.validFrom <= :month " +
           "AND (p.validTo IS NULL OR p.validTo >= :month)")
    List<DoctorProfessionPeriod> findAllActiveAt(@Param("month") String month);

    /** Періоди конкретної пари (лікар, професія) — для split/trim при призначенні. */
    @Query("SELECT p FROM DoctorProfessionPeriod p WHERE p.doctorId = :doctorId " +
           "AND p.professionId = :professionId ORDER BY p.validFrom")
    List<DoctorProfessionPeriod> findByPair(@Param("doctorId") UUID doctorId,
                                            @Param("professionId") UUID professionId);

    boolean existsByProfessionId(UUID professionId);

    @Modifying
    @Query("DELETE FROM DoctorProfessionPeriod p WHERE p.doctorId = :doctorId")
    void deleteByDoctorId(@Param("doctorId") UUID doctorId);
}
