package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Норми професії по періодах ("YYYY-MM").
 * planPerRate = multiplyByDays ? dailyNorm * робочіДні
 *                              : dailyNorm * робочіДні / treatmentDuration
 * (multiplyByDays == колонка "Поліклініка (+/-)" у Excel).
 */
@Entity
@Table(name = "hr_profession_norm_periods")
@Getter
@Setter
class ProfessionNormPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "profession_id", nullable = false)
    private UUID professionId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    /** Норма навантаження на день. */
    @Column(name = "daily_norm", nullable = false, precision = 15, scale = 6)
    private BigDecimal dailyNorm;

    /** Тривалість лікування (днів). Ігнорується, якщо multiplyByDays. */
    @Column(name = "treatment_duration", nullable = false, precision = 15, scale = 6)
    private BigDecimal treatmentDuration;

    /** true = поліклініка ("+"): план = норма × робочі дні, без ділення на тривалість. */
    @Column(name = "multiply_by_days", nullable = false)
    private boolean multiplyByDays;
}
