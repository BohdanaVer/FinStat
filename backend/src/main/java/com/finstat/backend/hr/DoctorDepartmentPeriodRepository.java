package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface DoctorDepartmentPeriodRepository extends JpaRepository<DoctorDepartmentPeriod, UUID> {

    List<DoctorDepartmentPeriod> findByDoctorIdOrderByValidFrom(UUID doctorId);

    @Query("SELECT p FROM DoctorDepartmentPeriod p WHERE p.doctorId = :doctorId " +
           "AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<DoctorDepartmentPeriod> findActiveAt(@Param("doctorId") UUID doctorId, @Param("month") String month);

    @Query("SELECT p FROM DoctorDepartmentPeriod p WHERE p.validFrom <= :month " +
           "AND (p.validTo IS NULL OR p.validTo >= :month)")
    List<DoctorDepartmentPeriod> findAllActiveAt(@Param("month") String month);

    List<DoctorDepartmentPeriod> findByDoctorIdAndValidFromGreaterThanEqual(UUID doctorId, String validFrom);

    @Query("SELECT p FROM DoctorDepartmentPeriod p WHERE p.doctorId = :doctorId " +
           "AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<DoctorDepartmentPeriod> findLeftCrossing(@Param("doctorId") UUID doctorId, @Param("from") String from);

    boolean existsByDepartmentId(UUID departmentId);

    @Modifying
    @Query("DELETE FROM DoctorDepartmentPeriod p WHERE p.doctorId = :doctorId")
    void deleteByDoctorId(@Param("doctorId") UUID doctorId);
}
