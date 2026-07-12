package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

interface DoctorRepository extends JpaRepository<Doctor, UUID> {

    List<Doctor> findAllByOrderByOrderInDept();

    boolean existsByFullName(String fullName);

    boolean existsByFullNameAndIdNot(String fullName, UUID id);

    @Query("SELECT COALESCE(MAX(d.orderInDept), -1) FROM Doctor d")
    int findMaxOrderInDept();
}
