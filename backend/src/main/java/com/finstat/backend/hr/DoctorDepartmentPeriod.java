package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

/**
 * Приналежність лікаря до відділення по періодах ("YYYY-MM").
 * Один активний період на лікаря на місяць; дірки дозволені (лікар ще не найнятий / звільнений).
 */
@Entity
@Table(name = "hr_doctor_department_periods")
@Getter
@Setter
class DoctorDepartmentPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "doctor_id", nullable = false)
    private UUID doctorId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    @Column(name = "department_id", nullable = false)
    private UUID departmentId;
}
