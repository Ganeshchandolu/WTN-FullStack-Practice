package com.wipro.kafka;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/events")
public class StudentEventProducer {
    private final KafkaTemplate<String, String> kafka;
    public StudentEventProducer(KafkaTemplate<String, String> kafka) { this.kafka = kafka; }

    @PostMapping("/register")
    public String publishRegistration(@RequestParam String studentName) {
        String event = "STUDENT_REGISTERED:" + studentName;
        kafka.send("student-events", event);
        return "Published -> " + event;
    }
}
