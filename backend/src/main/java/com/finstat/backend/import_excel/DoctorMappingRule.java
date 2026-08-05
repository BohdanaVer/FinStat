package com.finstat.backend.import_excel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

/**
 * Історія синонімів ПІБ лікаря → лікар у Кадрах (аналог MappingRule для колонок).
 * Глобальна: лікар — одна людина незалежно від типу звіту.
 */
@Entity
@Table(name = "doctor_mapping_rules")
@Getter
@Setter
class DoctorMappingRule {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "raw_name", nullable = false, unique = true, length = 255)
    private String rawName;

    @Column(name = "doctor_id", nullable = false)
    private UUID doctorId;
}
