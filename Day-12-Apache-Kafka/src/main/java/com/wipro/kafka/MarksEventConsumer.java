package com.wipro.kafka;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

@Service
public class MarksEventConsumer {
    @KafkaListener(topics = "student-events", groupId = "marks-service-group")
    public void consume(String message) {
        System.out.println("[MarksService] Received Kafka Event: " + message);
    }
}
