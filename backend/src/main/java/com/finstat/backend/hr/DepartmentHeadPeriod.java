package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

/**
 * Завідувач відділення по періодах ("YYYY-MM").
 * Один активний запис на відділення на місяць — інваріант "завідувач може бути лише 1"
 * забезпечується самою моделлю (одне активне значення на ключ departmentId).
 * Дірки дозволені (відділення без завідувача).
 */
@Entity
@Table(name = "hr_department_head_periods")
@Getter
@Setter
class DepartmentHeadPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "department_id", nullable = false)
    private UUID departmentId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    @Column(name = "doctor_id", nullable = false)
    private UUID doctorId;
}
