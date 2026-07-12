package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Пропуск лікаря. Зберігаємо реальні дати (не "YYYY-MM"), бо для плану треба
 * рахувати точну кількість буднів у межах конкретного місяця (як NETWORKDAYS у Excel).
 */
@Entity
@Table(name = "hr_doctor_absences")
@Getter
@Setter
class DoctorAbsence {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "doctor_id", nullable = false)
    private UUID doctorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 20)
    private AbsenceType type;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;
}
