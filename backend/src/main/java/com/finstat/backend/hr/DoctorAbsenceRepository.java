package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

interface DoctorAbsenceRepository extends JpaRepository<DoctorAbsence, UUID> {

    List<DoctorAbsence> findByDoctorIdOrderByStartDate(UUID doctorId);

    /** Усі пропуски, що перетинаються з [from, to] — для обрахунку плану за місяць. */
    @Query("SELECT a FROM DoctorAbsence a WHERE a.startDate <= :to AND a.endDate >= :from")
    List<DoctorAbsence> findOverlapping(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Modifying
    @Query("DELETE FROM DoctorAbsence a WHERE a.doctorId = :doctorId")
    void deleteByDoctorId(@Param("doctorId") UUID doctorId);
}
