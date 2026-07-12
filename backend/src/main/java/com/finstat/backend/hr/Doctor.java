package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(name = "hr_doctors")
@Getter
@Setter
public class Doctor {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "full_name", nullable = false, unique = true, length = 200)
    private String fullName;

    @Column(length = 500)
    private String notes;

    /** Порядок лікаря всередині свого відділення (drag-drop, лише для відображення). */
    @Column(name = "order_in_dept", nullable = false)
    private int orderInDept;
}
