package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

interface DepartmentRepository extends JpaRepository<Department, UUID> {

    List<Department> findAllByOrderByDisplayOrder();

    boolean existsByName(String name);

    boolean existsByNameAndIdNot(String name, UUID id);

    @Query("SELECT COALESCE(MAX(d.displayOrder), -1) FROM Department d")
    int findMaxDisplayOrder();
}
