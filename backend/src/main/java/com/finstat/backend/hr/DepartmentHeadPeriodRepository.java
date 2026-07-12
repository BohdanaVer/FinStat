package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface DepartmentHeadPeriodRepository extends JpaRepository<DepartmentHeadPeriod, UUID> {

    List<DepartmentHeadPeriod> findByDepartmentIdOrderByValidFrom(UUID departmentId);

    @Query("SELECT p FROM DepartmentHeadPeriod p WHERE p.departmentId = :departmentId " +
           "AND p.validFrom <= :month AND (p.validTo IS NULL OR p.validTo >= :month)")
    Optional<DepartmentHeadPeriod> findActiveAt(@Param("departmentId") UUID departmentId,
                                                @Param("month") String month);

    @Query("SELECT p FROM DepartmentHeadPeriod p WHERE p.validFrom <= :month " +
           "AND (p.validTo IS NULL OR p.validTo >= :month)")
    List<DepartmentHeadPeriod> findAllActiveAt(@Param("month") String month);

    List<DepartmentHeadPeriod> findByDepartmentIdAndValidFromGreaterThanEqual(UUID departmentId, String validFrom);

    @Query("SELECT p FROM DepartmentHeadPeriod p WHERE p.departmentId = :did " +
           "AND p.validFrom < :from AND (p.validTo IS NULL OR p.validTo >= :from)")
    List<DepartmentHeadPeriod> findLeftCrossing(@Param("did") UUID did, @Param("from") String from);

    @Modifying
    @Query("DELETE FROM DepartmentHeadPeriod p WHERE p.departmentId = :departmentId")
    void deleteByDepartmentId(@Param("departmentId") UUID departmentId);

    @Modifying
    @Query("DELETE FROM DepartmentHeadPeriod p WHERE p.doctorId = :doctorId")
    void deleteByDoctorId(@Param("doctorId") UUID doctorId);
}
