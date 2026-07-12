package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(name = "hr_departments")
@Getter
@Setter
public class Department {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(nullable = false, unique = true, length = 200)
    private String name;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;
}
